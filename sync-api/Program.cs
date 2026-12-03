using System.Text.Json;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls("http://0.0.0.0:5080");
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.SetIsOriginAllowed(IsAllowedOrigin)
        .AllowAnyHeader()
        .AllowAnyMethod()));

var app = builder.Build();
app.UseCors();

var store = new SyncedRecordStore(
    Path.Combine(app.Environment.ContentRootPath, "data", "synced-records.json"));
await store.InitializeAsync();

app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }));
app.MapGet("/api/network", (HttpContext context) =>
{
    var wifiInterface = NetworkInterface.GetAllNetworkInterfaces()
        .Where(adapter =>
            adapter.NetworkInterfaceType == NetworkInterfaceType.Wireless80211 &&
            adapter.OperationalStatus == OperationalStatus.Up)
        .SelectMany(adapter => adapter.GetIPProperties().UnicastAddresses
            .Where(address => address.Address.AddressFamily == AddressFamily.InterNetwork)
            .Select(address => new WifiInterfaceInfo(
                adapter.Name,
                address.Address,
                address.IPv4Mask)))
        .FirstOrDefault();

    var clientAddress = context.Connection.RemoteIpAddress;
    var sameWifiNetwork = wifiInterface is not null &&
                          (IPAddress.IsLoopback(clientAddress ?? IPAddress.None) ||
                           IsInSameSubnet(clientAddress, wifiInterface.Address, wifiInterface.Mask));

    return Results.Ok(new
    {
        wifiInterfaceAvailable = wifiInterface is not null,
        interfaceName = wifiInterface?.Name,
        serverIp = wifiInterface?.Address.ToString(),
        sameWifiNetwork
    });
});
app.MapGet("/api/records", async () =>
    Results.Ok(await store.GetRecordsAsync()));

app.MapPost("/api/records/sync", async (SyncRequest request) =>
{
    if (string.IsNullOrWhiteSpace(request.Id) ||
        request.Id.Length > 128 ||
        string.IsNullOrWhiteSpace(request.Content) ||
        request.Content.Length > 1000 ||
        request.CreatedAt is null)
    {
        return Results.BadRequest(new { accepted = false, error = "El registro no es válido." });
    }

    var result = await store.SaveAsync(request);
    if (!result.Accepted)
    {
        return Results.Conflict(new { accepted = false, error = "El identificador ya existe con otros datos." });
    }

    return Results.Ok(new
    {
        accepted = true,
        id = request.Id,
        duplicate = result.Duplicate
    });
});

app.Run();

static bool IsInSameSubnet(IPAddress? clientAddress, IPAddress wifiAddress, IPAddress subnetMask)
{
    if (clientAddress is null) return false;
    if (clientAddress.IsIPv4MappedToIPv6) clientAddress = clientAddress.MapToIPv4();
    if (clientAddress.AddressFamily != AddressFamily.InterNetwork) return false;

    var clientBytes = clientAddress.GetAddressBytes();
    var wifiBytes = wifiAddress.GetAddressBytes();
    var maskBytes = subnetMask.GetAddressBytes();
    if (clientBytes.Length != wifiBytes.Length || wifiBytes.Length != maskBytes.Length) return false;

    for (var index = 0; index < clientBytes.Length; index++)
    {
        if ((clientBytes[index] & maskBytes[index]) != (wifiBytes[index] & maskBytes[index])) return false;
    }

    return true;
}

static bool IsAllowedOrigin(string origin)
{
    if (origin is "null" or "capacitor://localhost" or "ionic://localhost") return true;
    if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri)) return false;
    if ((uri.Host is "localhost" or "127.0.0.1" or "::1") &&
        (uri.Port == 5173 || uri.IsDefaultPort)) return true;
    if (uri.Port != 5173 || !IPAddress.TryParse(uri.Host, out var address) ||
        address.AddressFamily != AddressFamily.InterNetwork) return false;

    var bytes = address.GetAddressBytes();
    return bytes[0] == 10 ||
           bytes[0] == 192 && bytes[1] == 168 ||
           bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31;
}

internal sealed record WifiInterfaceInfo(string Name, IPAddress Address, IPAddress Mask);

internal sealed record SyncRequest(string? Id, string? Content, DateTimeOffset? CreatedAt);

internal sealed record SyncedRecord(
    string Id,
    string Content,
    DateTimeOffset CreatedAt,
    DateTimeOffset SyncedAt);

internal sealed record SaveResult(bool Accepted, bool Duplicate);

internal sealed class SyncedRecordStore(string filePath)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true
    };

    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly List<SyncedRecord> _records = [];

    public async Task InitializeAsync()
    {
        await _gate.WaitAsync();
        try
        {
            if (!File.Exists(filePath))
            {
                Directory.CreateDirectory(Path.GetDirectoryName(filePath)!);
                return;
            }

            var json = await File.ReadAllTextAsync(filePath);
            var savedRecords = JsonSerializer.Deserialize<List<SyncedRecord>>(json, JsonOptions);
            if (savedRecords is null || savedRecords.Any(record =>
                    string.IsNullOrWhiteSpace(record.Id) ||
                    string.IsNullOrWhiteSpace(record.Content)))
            {
                throw new InvalidDataException("El archivo de registros sincronizados tiene un formato inválido.");
            }

            _records.AddRange(savedRecords);
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task<IReadOnlyList<SyncedRecord>> GetRecordsAsync()
    {
        await _gate.WaitAsync();
        try
        {
            return _records
                .OrderByDescending(record => record.SyncedAt)
                .ToArray();
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task<SaveResult> SaveAsync(SyncRequest request)
    {
        await _gate.WaitAsync();
        try
        {
            var existingIndex = _records.FindIndex(record => record.Id == request.Id);
            if (existingIndex >= 0)
            {
                var existing = _records[existingIndex];
                if (existing.Content == request.Content)
                {
                    return new SaveResult(true, true);
                }

                var updated = existing with
                {
                    Content = request.Content!,
                    SyncedAt = DateTimeOffset.UtcNow
                };
                _records[existingIndex] = updated;
                try
                {
                    await PersistAsync();
                }
                catch
                {
                    _records[existingIndex] = existing;
                    throw;
                }

                return new SaveResult(true, false);
            }

            var record = new SyncedRecord(
                request.Id!,
                request.Content!,
                request.CreatedAt!.Value,
                DateTimeOffset.UtcNow);
            _records.Add(record);

            try
            {
                await PersistAsync();
            }
            catch
            {
                _records.Remove(record);
                throw;
            }

            return new SaveResult(true, false);
        }
        finally
        {
            _gate.Release();
        }
    }

    private async Task PersistAsync()
    {
        var temporaryPath = $"{filePath}.tmp";
        var json = JsonSerializer.Serialize(_records, JsonOptions);
        await File.WriteAllTextAsync(temporaryPath, json);
        File.Move(temporaryPath, filePath, overwrite: true);
    }
}
