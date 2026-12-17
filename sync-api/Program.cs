using System.ComponentModel;
using System.Diagnostics;
using System.IO.Compression;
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

var windowsRadioService = new WindowsRadioService();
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
app.MapGet("/api/host/wifi/networks", async (HttpContext context, CancellationToken cancellationToken) =>
{
    if (!IsLocalOrSameWifiNetwork(context)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    try
    {
        return Results.Ok(await windowsRadioService.ScanWifiAsync(cancellationToken));
    }
    catch (WindowsRadioException error)
    {
        app.Logger.LogWarning("Windows Wi-Fi scan failed: {Code}", error.Code);
        return Results.Json(
            new { error = error.Message, code = error.Code },
            statusCode: StatusCodes.Status503ServiceUnavailable);
    }
});
app.MapPost("/api/host/wifi/connect", async (
    WindowsWifiConnectRequest request,
    HttpContext context,
    CancellationToken cancellationToken) =>
{
    if (!IsLoopbackRequest(context) || !IsLocalCarNestOrigin(context))
        return Results.StatusCode(StatusCodes.Status403Forbidden);
    try
    {
        var connected = await windowsRadioService.ConnectWifiAsync(request, cancellationToken);
        return connected
            ? Results.Ok(new { connected = true })
            : Results.Conflict(new { connected = false, error = "Windows no confirmó la conexión a la red." });
    }
    catch (WindowsRadioException error)
    {
        app.Logger.LogWarning("Windows Wi-Fi connection failed: {Code}", error.Code);
        return Results.BadRequest(new { connected = false, error = error.Message, code = error.Code });
    }
});
app.MapGet("/api/host/bluetooth/devices", async (HttpContext context, CancellationToken cancellationToken) =>
{
    if (!IsLocalOrSameWifiNetwork(context)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    try
    {
        var result = await Task.Run(
            () => windowsRadioService.ScanBluetooth(issueInquiry: true),
            cancellationToken);
        return Results.Ok(result);
    }
    catch (WindowsRadioException error)
    {
        app.Logger.LogWarning("Windows Bluetooth scan failed: {Code}", error.Code);
        return Results.Json(
            new { error = error.Message, code = error.Code },
            statusCode: StatusCodes.Status503ServiceUnavailable);
    }
});
app.MapGet("/api/host/bluetooth/devices/{address}", (string address, HttpContext context) =>
{
    if (!IsLocalOrSameWifiNetwork(context)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    try
    {
        var device = windowsRadioService.GetBluetoothDevice(address);
        return Results.Ok(new { found = device is not null, device });
    }
    catch (WindowsRadioException error)
    {
        return Results.BadRequest(new { error = error.Message, code = error.Code });
    }
});
app.MapPost("/api/host/bluetooth/connect", (BluetoothConnectRequest request, HttpContext context) =>
{
    if (!IsLocalOrSameWifiNetwork(context)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    try
    {
        windowsRadioService.OpenBluetoothSettings(request.Address);
        return Results.Ok(new
        {
            settingsOpened = true,
            message = "Confirma la conexión del dispositivo en los ajustes Bluetooth de Windows."
        });
    }
    catch (WindowsRadioException error)
    {
        return Results.BadRequest(new { settingsOpened = false, error = error.Message, code = error.Code });
    }
});
app.MapPost("/api/host/bluetooth/disconnect", (BluetoothConnectRequest request, HttpContext context) =>
{
    if (!IsLocalOrSameWifiNetwork(context)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    try
    {
        windowsRadioService.OpenBluetoothSettings(request.Address);
        return Results.Ok(new
        {
            settingsOpened = true,
            message = "Confirma la desconexión del dispositivo en los ajustes Bluetooth de Windows."
        });
    }
    catch (WindowsRadioException error)
    {
        return Results.BadRequest(new { settingsOpened = false, error = error.Message, code = error.Code });
    }
});
app.MapPost("/api/host/bluetooth/transfer", async (HttpContext context, CancellationToken cancellationToken) =>
{
    if (!IsLoopbackRequest(context) || !IsLocalCarNestOrigin(context))
        return Results.StatusCode(StatusCodes.Status403Forbidden);

    var form = await context.Request.ReadFormAsync(cancellationToken);
    var address = form["deviceAddress"].ToString();
    if (string.IsNullOrWhiteSpace(address))
        return Results.BadRequest(new { error = "Selecciona un dispositivo Bluetooth emparejado.", code = "DEVICE_REQUIRED" });

    WindowsBluetoothDevice? device;
    try
    {
        device = windowsRadioService.GetBluetoothDevice(address);
    }
    catch (WindowsRadioException error)
    {
        return Results.BadRequest(new { error = error.Message, code = error.Code });
    }
    if (device is null || (!device.Remembered && !device.Connected))
        return Results.Conflict(new { error = "El dispositivo no aparece emparejado en Windows.", code = "BLUETOOTH_DEVICE_NOT_PAIRED" });

    var records = form["records"].FirstOrDefault();
    if (string.IsNullOrWhiteSpace(records) && form.Files.Count == 0)
        return Results.BadRequest(new { error = "Agrega datos de CarNest o selecciona archivos.", code = "TRANSFER_CONTENT_REQUIRED" });
    if (records is not null)
    {
        try
        {
            using var document = JsonDocument.Parse(records);
            if (document.RootElement.ValueKind != JsonValueKind.Array)
                return Results.BadRequest(new { error = "Los datos de CarNest no tienen un formato válido.", code = "INVALID_TRANSFER_RECORDS" });
        }
        catch (JsonException)
        {
            return Results.BadRequest(new { error = "Los datos de CarNest no tienen un formato válido.", code = "INVALID_TRANSFER_RECORDS" });
        }
    }

    var userProfile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
    if (string.IsNullOrWhiteSpace(userProfile))
        return Results.Problem("No se pudo determinar la carpeta de usuario de Windows.", statusCode: StatusCodes.Status500InternalServerError);

    var transferFolder = Path.Combine(userProfile, "Downloads", "CarNest-Transfers");
    Directory.CreateDirectory(transferFolder);
    var packageName = $"CarNest-{DateTimeOffset.Now:yyyyMMdd-HHmmss}-{Guid.NewGuid():N}.zip";
    var packagePath = Path.Combine(transferFolder, packageName);
    var entryNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

    using (var archive = ZipFile.Open(packagePath, ZipArchiveMode.Create))
    {
        if (records is not null)
        {
            var recordEntry = archive.CreateEntry("registros-carnest.json", CompressionLevel.Fastest);
            await using var entryStream = recordEntry.Open();
            await using var writer = new StreamWriter(entryStream, new System.Text.UTF8Encoding(false));
            await writer.WriteAsync(records.AsMemory(), cancellationToken);
        }

        foreach (var file in form.Files)
        {
            var fileName = Path.GetFileName(file.FileName);
            if (string.IsNullOrWhiteSpace(fileName)) fileName = "archivo.bin";
            foreach (var invalidCharacter in Path.GetInvalidFileNameChars())
                fileName = fileName.Replace(invalidCharacter, '_');

            var baseName = Path.GetFileNameWithoutExtension(fileName);
            var extension = Path.GetExtension(fileName);
            var uniqueName = fileName;
            var suffix = 2;
            while (!entryNames.Add(uniqueName))
                uniqueName = $"{baseName} ({suffix++}){extension}";

            var entry = archive.CreateEntry($"archivos/{uniqueName}", CompressionLevel.Fastest);
            await using var entryStream = entry.Open();
            await using var fileStream = file.OpenReadStream();
            await fileStream.CopyToAsync(entryStream, cancellationToken);
        }
    }

    try
    {
        var assistant = Process.Start(new ProcessStartInfo
        {
            FileName = Path.Combine(Environment.SystemDirectory, "fsquirt.exe"),
            Arguments = "-send",
            UseShellExecute = true
        });
        if (assistant is null)
            throw new InvalidOperationException("Windows no inició el asistente de transferencia Bluetooth.");
    }
    catch (Win32Exception error)
    {
        app.Logger.LogWarning("Windows Bluetooth transfer assistant failed: {Message}", error.Message);
        return Results.Json(
            new { error = "El paquete se creó, pero no se pudo abrir el asistente Bluetooth de Windows.", code = "BLUETOOTH_TRANSFER_ASSISTANT_FAILED", packageName },
            statusCode: StatusCodes.Status503ServiceUnavailable);
    }
    catch (InvalidOperationException error)
    {
        app.Logger.LogWarning("Windows Bluetooth transfer assistant failed: {Message}", error.Message);
        return Results.Json(
            new { error = "El paquete se creó, pero no se pudo abrir el asistente Bluetooth de Windows.", code = "BLUETOOTH_TRANSFER_ASSISTANT_FAILED", packageName },
            statusCode: StatusCodes.Status503ServiceUnavailable);
    }

    return Results.Ok(new
    {
        assistantOpened = true,
        packageName,
        deviceName = device.Name,
        message = "Completa la selección del archivo y del dispositivo en el asistente de Windows."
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

static bool IsLocalOrSameWifiNetwork(HttpContext context)
{
    var clientAddress = context.Connection.RemoteIpAddress;
    if (clientAddress is not null && IPAddress.IsLoopback(clientAddress)) return true;

    var wifiInterface = NetworkInterface.GetAllNetworkInterfaces()
        .Where(adapter =>
            adapter.NetworkInterfaceType == NetworkInterfaceType.Wireless80211 &&
            adapter.OperationalStatus == OperationalStatus.Up)
        .SelectMany(adapter => adapter.GetIPProperties().UnicastAddresses
            .Where(address => address.Address.AddressFamily == AddressFamily.InterNetwork)
            .Select(address => new WifiInterfaceInfo(adapter.Name, address.Address, address.IPv4Mask)))
        .FirstOrDefault();

    return wifiInterface is not null &&
           IsInSameSubnet(clientAddress, wifiInterface.Address, wifiInterface.Mask);
}

static bool IsLoopbackRequest(HttpContext context)
{
    var clientAddress = context.Connection.RemoteIpAddress;
    if (clientAddress?.IsIPv4MappedToIPv6 == true) clientAddress = clientAddress.MapToIPv4();
    return clientAddress is not null && IPAddress.IsLoopback(clientAddress);
}

static bool IsLocalCarNestOrigin(HttpContext context)
{
    var origin = context.Request.Headers.Origin.ToString();
    return Uri.TryCreate(origin, UriKind.Absolute, out var uri) &&
           uri.Scheme == Uri.UriSchemeHttp &&
           (uri.Host is "localhost" or "127.0.0.1" or "::1") &&
           uri.Port is 5173 or 4173;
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

internal sealed record BluetoothConnectRequest(string Address);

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
