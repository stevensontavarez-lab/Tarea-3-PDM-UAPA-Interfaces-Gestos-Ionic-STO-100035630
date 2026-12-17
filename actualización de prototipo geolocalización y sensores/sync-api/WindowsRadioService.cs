using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml.Linq;

internal sealed class WindowsRadioService
{
    private static readonly Regex SsidLine = new(@"^\s*SSID\s+\d+\s*:\s*(.*?)\s*$", RegexOptions.Compiled | RegexOptions.IgnoreCase);
    private static readonly Regex SignalLine = new(@"^\s*(?:Signal|Señal)\s*:\s*(\d+)\s*%", RegexOptions.Compiled | RegexOptions.IgnoreCase);
    private static readonly Regex AuthenticationLine = new(@"^\s*(?:Authentication|Autenticaci[oó]n)\s*:\s*(.*?)\s*$", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    public async Task<WindowsWifiScanResult> ScanWifiAsync(CancellationToken cancellationToken)
    {
        EnsureWindows();
        var output = await RunNetshAsync(["wlan", "show", "networks", "mode=bssid"], cancellationToken);
        var networks = new List<WindowsWifiNetwork>();
        WindowsWifiNetwork? current = null;

        foreach (var line in output.Split(["\r\n", "\n"], StringSplitOptions.None))
        {
            var ssidMatch = SsidLine.Match(line);
            if (ssidMatch.Success)
            {
                if (current is not null && current.Ssid.Length > 0) networks.Add(current);
                current = new WindowsWifiNetwork(ssidMatch.Groups[1].Value, null, "unsupported", true);
                continue;
            }

            if (current is null) continue;

            var signalMatch = SignalLine.Match(line);
            if (signalMatch.Success)
            {
                current = current with { SignalPercent = int.Parse(signalMatch.Groups[1].Value, CultureInfo.InvariantCulture) };
                continue;
            }

            var authenticationMatch = AuthenticationLine.Match(line);
            if (authenticationMatch.Success)
            {
                var authentication = authenticationMatch.Groups[1].Value.Trim();
                var security = GetWifiSecurity(authentication);
                current = current with
                {
                    Security = security,
                    RequiresPassword = security != "open"
                };
            }
        }

        if (current is not null && current.Ssid.Length > 0) networks.Add(current);

        var connectedSsid = ParseConnectedSsid(
            await RunNetshAsync(["wlan", "show", "interfaces"], cancellationToken));
        networks = networks
            .GroupBy(network => network.Ssid, StringComparer.Ordinal)
            .Select(group => group.OrderByDescending(network => network.SignalPercent ?? -1).First() with
            {
                Connected = string.Equals(group.Key, connectedSsid, StringComparison.Ordinal)
            })
            .OrderByDescending(network => network.SignalPercent ?? -1)
            .ToList();

        return new WindowsWifiScanResult(true, networks);
    }

    public WindowsBluetoothScanResult ScanBluetooth(bool issueInquiry)
    {
        EnsureWindows();
        var search = new BluetoothDeviceSearchParams
        {
            Size = (uint)Marshal.SizeOf<BluetoothDeviceSearchParams>(),
            ReturnAuthenticated = true,
            ReturnRemembered = true,
            ReturnUnknown = issueInquiry,
            ReturnConnected = true,
            IssueInquiry = issueInquiry,
            TimeoutMultiplier = issueInquiry ? (byte)4 : (byte)1,
            RadioHandle = IntPtr.Zero
        };
        var info = CreateBluetoothDeviceInfo();
        var findHandle = BluetoothFindFirstDevice(ref search, ref info);
        if (findHandle == IntPtr.Zero)
        {
            var error = Marshal.GetLastWin32Error();
            if (error is not 0 and not 259)
            {
                throw new WindowsRadioException("BLUETOOTH_SCAN_FAILED", $"La búsqueda Bluetooth de Windows falló ({error}).");
            }
            return new WindowsBluetoothScanResult(true, []);
        }

        var devices = new Dictionary<string, WindowsBluetoothDevice>(StringComparer.OrdinalIgnoreCase);
        try
        {
            do
            {
                var address = FormatBluetoothAddress(info.Address);
                if (!devices.ContainsKey(address))
                {
                    devices.Add(address, new WindowsBluetoothDevice(
                        string.IsNullOrWhiteSpace(info.Name) ? "Dispositivo sin nombre" : info.Name.Trim(),
                        address,
                        info.IsConnected,
                        info.IsRemembered || info.IsAuthenticated));
                }
                info = CreateBluetoothDeviceInfo();
            }
            while (BluetoothFindNextDevice(findHandle, ref info));
        }
        finally
        {
            BluetoothFindDeviceClose(findHandle);
        }

        return new WindowsBluetoothScanResult(true, devices.Values.ToArray());
    }

    public WindowsBluetoothDevice? GetBluetoothDevice(string address)
    {
        var normalizedAddress = NormalizeBluetoothAddress(address);
        var device = ScanBluetooth(issueInquiry: false).Devices
            .FirstOrDefault(candidate => candidate.Address == normalizedAddress);
        return device;
    }

    public void OpenBluetoothSettings(string address)
    {
        _ = NormalizeBluetoothAddress(address);
        EnsureWindows();
        Process.Start(new ProcessStartInfo
        {
            FileName = "ms-settings:bluetooth",
            UseShellExecute = true
        });
    }

    public async Task<bool> ConnectWifiAsync(
        WindowsWifiConnectRequest request,
        CancellationToken cancellationToken)
    {
        EnsureWindows();
        ValidateWifiRequest(request);

        var profileName = $"CarNest-{Guid.NewGuid():N}";
        var interfaceGuid = SetWifiProfileAndConnect(
            profileName,
            CreateWifiProfile(request, profileName).ToString(SaveOptions.DisableFormatting));
        try
        {
            var deadline = DateTimeOffset.UtcNow.AddSeconds(25);
            while (DateTimeOffset.UtcNow < deadline)
            {
                cancellationToken.ThrowIfCancellationRequested();
                var interfaces = await RunNetshAsync(["wlan", "show", "interfaces"], cancellationToken);
                if (IsConnectedToSsid(interfaces, request.Ssid)) return true;
                await Task.Delay(TimeSpan.FromMilliseconds(750), cancellationToken);
            }
        }
        catch (WindowsRadioException)
        {
            DeleteWifiProfile(interfaceGuid, profileName);
            throw;
        }
        catch (OperationCanceledException)
        {
            DeleteWifiProfile(interfaceGuid, profileName);
            throw;
        }

        DeleteWifiProfile(interfaceGuid, profileName);
        return false;
    }

    private static async Task<string> RunNetshAsync(string[] arguments, CancellationToken cancellationToken)
    {
        var startInfo = new ProcessStartInfo("netsh.exe")
        {
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
            CreateNoWindow = true
        };
        foreach (var argument in arguments) startInfo.ArgumentList.Add(argument);

        using var process = new Process { StartInfo = startInfo };
        if (!process.Start()) throw new WindowsRadioException("WINDOWS_COMMAND_FAILED", "No se pudo iniciar la herramienta de red de Windows.");

        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromSeconds(15));
        var standardOutput = process.StandardOutput.ReadToEndAsync(timeout.Token);
        var standardError = process.StandardError.ReadToEndAsync(timeout.Token);
        try
        {
            await process.WaitForExitAsync(timeout.Token);
            var output = await standardOutput;
            var error = await standardError;
            if (process.ExitCode != 0)
            {
                throw new WindowsRadioException(
                    "WINDOWS_COMMAND_FAILED",
                    string.IsNullOrWhiteSpace(error) ? "Windows rechazó la operación de red." : error.Trim());
            }
            return output;
        }
        catch (OperationCanceledException)
        {
            if (!process.HasExited) process.Kill(entireProcessTree: true);
            throw;
        }
    }

    private static XDocument CreateWifiProfile(WindowsWifiConnectRequest request, string profileName)
    {
        XNamespace wlan = "http://www.microsoft.com/networking/WLAN/profile/v1";
        var authentication = request.Security switch
        {
            "wpa2" => "WPA2PSK",
            "wpa3" => "WPA3SAE",
            _ => "open"
        };
        var security = new XElement(wlan + "authEncryption",
            new XElement(wlan + "authentication", authentication),
            new XElement(wlan + "encryption", request.Security == "open" ? "none" : "AES"),
            new XElement(wlan + "useOneX", "false"));
        var securityProfile = new XElement(wlan + "security", security);
        if (request.Security != "open")
        {
            securityProfile.Add(new XElement(wlan + "sharedKey",
                new XElement(wlan + "keyType", "passPhrase"),
                new XElement(wlan + "protected", "false"),
                new XElement(wlan + "keyMaterial", request.Password)));
        }

        return new XDocument(new XElement(wlan + "WLANProfile",
            new XElement(wlan + "name", profileName),
            new XElement(wlan + "SSIDConfig", new XElement(wlan + "SSID",
                new XElement(wlan + "name", request.Ssid),
                new XElement(wlan + "hex", Convert.ToHexString(Encoding.UTF8.GetBytes(request.Ssid))))),
            new XElement(wlan + "connectionType", "ESS"),
            new XElement(wlan + "connectionMode", "manual"),
            new XElement(wlan + "MSM", securityProfile)));
    }

    private static Guid SetWifiProfileAndConnect(string profileName, string profileXml)
    {
        var clientHandle = OpenWifiClient();
        try
        {
            var interfaceGuid = GetWifiInterfaceGuid(clientHandle);
            var status = WlanSetProfile(
                clientHandle,
                ref interfaceGuid,
                WlanProfileUser,
                profileXml,
                null,
                false,
                IntPtr.Zero,
                out var reasonCode);
            if (status != 0)
            {
                throw new WindowsRadioException(
                    "WINDOWS_PROFILE_FAILED",
                    $"Windows rechazó el perfil Wi-Fi ({status}, motivo {reasonCode}).");
            }

            var connection = new WlanConnectionParameters
            {
                ConnectionMode = WlanConnectionModeProfile,
                ProfileName = profileName,
                BssType = Dot11BssTypeInfrastructure
            };
            status = WlanConnect(clientHandle, ref interfaceGuid, ref connection, IntPtr.Zero);
            if (status != 0)
            {
                DeleteWifiProfile(clientHandle, interfaceGuid, profileName);
                throw new WindowsRadioException(
                    "WINDOWS_CONNECTION_FAILED",
                    $"Windows rechazó la solicitud de conexión ({status}).");
            }
            return interfaceGuid;
        }
        finally
        {
            WlanCloseHandle(clientHandle, IntPtr.Zero);
        }
    }

    private static void DeleteWifiProfile(Guid interfaceGuid, string profileName)
    {
        var clientHandle = OpenWifiClient();
        try
        {
            DeleteWifiProfile(clientHandle, interfaceGuid, profileName);
        }
        finally
        {
            WlanCloseHandle(clientHandle, IntPtr.Zero);
        }
    }

    private static void DeleteWifiProfile(IntPtr clientHandle, Guid interfaceGuid, string profileName)
    {
        var status = WlanDeleteProfile(clientHandle, ref interfaceGuid, profileName, IntPtr.Zero);
        if (status != 0)
        {
            throw new WindowsRadioException(
                "WINDOWS_PROFILE_CLEANUP_FAILED",
                $"Windows no pudo retirar el perfil Wi-Fi temporal ({status}).");
        }
    }

    private static IntPtr OpenWifiClient()
    {
        var status = WlanOpenHandle(2, IntPtr.Zero, out _, out var clientHandle);
        if (status != 0)
            throw new WindowsRadioException("WINDOWS_WIFI_UNAVAILABLE", $"No se pudo acceder al servicio Wi-Fi de Windows ({status}).");
        return clientHandle;
    }

    private static Guid GetWifiInterfaceGuid(IntPtr clientHandle)
    {
        var status = WlanEnumInterfaces(clientHandle, IntPtr.Zero, out var interfaceList);
        if (status != 0)
            throw new WindowsRadioException("WINDOWS_WIFI_UNAVAILABLE", $"Windows no pudo enumerar las interfaces Wi-Fi ({status}).");

        try
        {
            var header = Marshal.PtrToStructure<WlanInterfaceInfoListHeader>(interfaceList);
            if (header.NumberOfItems == 0)
                throw new WindowsRadioException("WINDOWS_WIFI_UNAVAILABLE", "Windows no encontró una interfaz Wi-Fi disponible.");

            var itemSize = Marshal.SizeOf<WlanInterfaceInfo>();
            var selected = Marshal.PtrToStructure<WlanInterfaceInfo>(IntPtr.Add(interfaceList, 8));
            for (var index = 1; index < header.NumberOfItems; index++)
            {
                var candidate = Marshal.PtrToStructure<WlanInterfaceInfo>(
                    IntPtr.Add(interfaceList, 8 + checked((int)index * itemSize)));
                if (candidate.State == WlanInterfaceStateConnected) return candidate.InterfaceGuid;
            }

            return selected.InterfaceGuid;
        }
        finally
        {
            WlanFreeMemory(interfaceList);
        }
    }

    private static void ValidateWifiRequest(WindowsWifiConnectRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Ssid) || Encoding.UTF8.GetByteCount(request.Ssid) > 32)
        {
            throw new WindowsRadioException("INVALID_SSID", "Selecciona un nombre de red Wi-Fi válido.");
        }
        if (request.Security is not ("open" or "wpa2" or "wpa3"))
        {
            throw new WindowsRadioException("UNSUPPORTED_WIFI_SECURITY", "Windows no admite este tipo de seguridad desde CarNest.");
        }
        if (request.Security != "open" && (request.Password is null || request.Password.Length < 8 || request.Password.Length > 63))
        {
            throw new WindowsRadioException("INVALID_WIFI_PASSWORD", "La contraseña Wi-Fi debe tener entre 8 y 63 caracteres.");
        }
    }

    private static string GetWifiSecurity(string authentication)
    {
        if (authentication.Contains("Open", StringComparison.OrdinalIgnoreCase) ||
            authentication.Contains("Abierta", StringComparison.OrdinalIgnoreCase))
            return "open";
        if (authentication.Contains("WPA3", StringComparison.OrdinalIgnoreCase)) return "wpa3";
        if (authentication.Contains("WPA2-Personal", StringComparison.OrdinalIgnoreCase))
            return "wpa2";
        return "unsupported";
    }

    private static string? ParseConnectedSsid(string output)
    {
        var stateIsConnected = Regex.IsMatch(
            output,
            @"^\s*(?:State|Estado)\s*:\s*(?:connected|conectado)\s*$",
            RegexOptions.Multiline | RegexOptions.IgnoreCase);
        if (!stateIsConnected) return null;

        var match = Regex.Match(output, @"^\s*SSID\s*:\s*(.*?)\s*$", RegexOptions.Multiline | RegexOptions.IgnoreCase);
        return match.Success ? match.Groups[1].Value : null;
    }

    private static bool IsConnectedToSsid(string output, string ssid)
    {
        var connectedSsid = ParseConnectedSsid(output);
        return string.Equals(connectedSsid, ssid, StringComparison.Ordinal);
    }

    private static BluetoothDeviceInfo CreateBluetoothDeviceInfo() => new()
    {
        Size = (uint)Marshal.SizeOf<BluetoothDeviceInfo>()
    };

    private static string FormatBluetoothAddress(ulong address)
    {
        var value = address.ToString("X12", CultureInfo.InvariantCulture);
        return string.Join(":", Enumerable.Range(0, 6).Select(index => value.Substring(index * 2, 2)));
    }

    private static string NormalizeBluetoothAddress(string address)
    {
        if (!Regex.IsMatch(address, @"\A(?:[0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}\z"))
            throw new WindowsRadioException("INVALID_BLUETOOTH_ADDRESS", "El dispositivo Bluetooth seleccionado no es válido.");
        return address.ToUpperInvariant();
    }

    private static void EnsureWindows()
    {
        if (!OperatingSystem.IsWindows())
            throw new WindowsRadioException("WINDOWS_RADIO_UNAVAILABLE", "Esta función requiere que el servicio esté ejecutándose en Windows.");
    }

    private const uint WlanProfileUser = 0x00000002;
    private const uint WlanConnectionModeProfile = 0;
    private const uint Dot11BssTypeInfrastructure = 1;
    private const uint WlanInterfaceStateConnected = 1;

    [DllImport("wlanapi.dll")]
    private static extern uint WlanOpenHandle(
        uint clientVersion,
        IntPtr reserved,
        out uint negotiatedVersion,
        out IntPtr clientHandle);

    [DllImport("wlanapi.dll")]
    private static extern uint WlanCloseHandle(IntPtr clientHandle, IntPtr reserved);

    [DllImport("wlanapi.dll")]
    private static extern uint WlanEnumInterfaces(
        IntPtr clientHandle,
        IntPtr reserved,
        out IntPtr interfaceList);

    [DllImport("wlanapi.dll", CharSet = CharSet.Unicode)]
    private static extern uint WlanSetProfile(
        IntPtr clientHandle,
        ref Guid interfaceGuid,
        uint flags,
        string profileXml,
        string? allUserProfileSecurity,
        [MarshalAs(UnmanagedType.Bool)] bool overwrite,
        IntPtr reserved,
        out uint reasonCode);

    [DllImport("wlanapi.dll", CharSet = CharSet.Unicode)]
    private static extern uint WlanConnect(
        IntPtr clientHandle,
        ref Guid interfaceGuid,
        ref WlanConnectionParameters connectionParameters,
        IntPtr reserved);

    [DllImport("wlanapi.dll", CharSet = CharSet.Unicode)]
    private static extern uint WlanDeleteProfile(
        IntPtr clientHandle,
        ref Guid interfaceGuid,
        string profileName,
        IntPtr reserved);

    [DllImport("wlanapi.dll")]
    private static extern void WlanFreeMemory(IntPtr memory);

    [DllImport("bthprops.cpl", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern IntPtr BluetoothFindFirstDevice(
        ref BluetoothDeviceSearchParams searchParams,
        ref BluetoothDeviceInfo deviceInfo);

    [DllImport("bthprops.cpl", SetLastError = true, CharSet = CharSet.Unicode)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool BluetoothFindNextDevice(IntPtr findHandle, ref BluetoothDeviceInfo deviceInfo);

    [DllImport("bthprops.cpl", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool BluetoothFindDeviceClose(IntPtr findHandle);

    [StructLayout(LayoutKind.Sequential)]
    private struct BluetoothDeviceSearchParams
    {
        public uint Size;
        [MarshalAs(UnmanagedType.Bool)] public bool ReturnAuthenticated;
        [MarshalAs(UnmanagedType.Bool)] public bool ReturnRemembered;
        [MarshalAs(UnmanagedType.Bool)] public bool ReturnUnknown;
        [MarshalAs(UnmanagedType.Bool)] public bool ReturnConnected;
        [MarshalAs(UnmanagedType.Bool)] public bool IssueInquiry;
        public byte TimeoutMultiplier;
        public IntPtr RadioHandle;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct BluetoothDeviceInfo
    {
        public uint Size;
        public ulong Address;
        public uint ClassOfDevice;
        [MarshalAs(UnmanagedType.Bool)] public bool IsConnected;
        [MarshalAs(UnmanagedType.Bool)] public bool IsRemembered;
        [MarshalAs(UnmanagedType.Bool)] public bool IsAuthenticated;
        public SystemTime LastSeen;
        public SystemTime LastUsed;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 248)] public string? Name;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct SystemTime
    {
        public ushort Year;
        public ushort Month;
        public ushort DayOfWeek;
        public ushort Day;
        public ushort Hour;
        public ushort Minute;
        public ushort Second;
        public ushort Milliseconds;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct WlanInterfaceInfoListHeader
    {
        public uint NumberOfItems;
        public uint Index;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct WlanInterfaceInfo
    {
        public Guid InterfaceGuid;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 256)] public string Description;
        public uint State;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct WlanConnectionParameters
    {
        public uint ConnectionMode;
        [MarshalAs(UnmanagedType.LPWStr)] public string ProfileName;
        public IntPtr Dot11Ssid;
        public IntPtr DesiredBssidList;
        public uint BssType;
        public uint Flags;
    }
}

internal sealed record WindowsWifiScanResult(bool Available, IReadOnlyList<WindowsWifiNetwork> Networks);
internal sealed record WindowsWifiNetwork(string Ssid, int? SignalPercent, string? Security, bool RequiresPassword, bool Connected = false);
internal sealed record WindowsBluetoothScanResult(bool Available, IReadOnlyList<WindowsBluetoothDevice> Devices);
internal sealed record WindowsBluetoothDevice(string Name, string Address, bool Connected, bool Remembered);
internal sealed record WindowsWifiConnectRequest(string Ssid, string Security, string? Password);
internal sealed class WindowsRadioException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}
