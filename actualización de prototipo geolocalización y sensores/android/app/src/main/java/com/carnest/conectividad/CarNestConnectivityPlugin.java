package com.carnest.conectividad;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothServerSocket;
import android.bluetooth.BluetoothSocket;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.wifi.ScanResult;
import android.net.wifi.WifiManager;
import android.net.wifi.WifiNetworkSpecifier;
import android.net.wifi.p2p.WifiP2pConfig;
import android.net.wifi.p2p.WifiP2pDevice;
import android.net.wifi.p2p.WifiP2pInfo;
import android.net.wifi.p2p.WifiP2pManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;

@CapacitorPlugin(
    name = "CarNestConnectivity",
    permissions = {
        @Permission(alias = "bluetoothScan", strings = { Manifest.permission.BLUETOOTH_SCAN }),
        @Permission(alias = "bluetoothConnect", strings = { Manifest.permission.BLUETOOTH_CONNECT }),
        @Permission(alias = "bluetoothAdvertise", strings = { Manifest.permission.BLUETOOTH_ADVERTISE }),
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION }),
        @Permission(alias = "nearbyWifi", strings = { Manifest.permission.NEARBY_WIFI_DEVICES })
    }
)
public class CarNestConnectivityPlugin extends Plugin {
    private static final UUID SERIAL_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService bluetoothExecutor = Executors.newSingleThreadExecutor();
    private final ExecutorService bluetoothServerExecutor = Executors.newSingleThreadExecutor();
    private final Map<String, BluetoothDevice> discoveredBluetoothDevices = new HashMap<>();
    private BluetoothAdapter bluetoothAdapter;
    private BluetoothServerSocket bluetoothServerSocket;
    private BluetoothSocket bluetoothSocket;
    private BroadcastReceiver bluetoothReceiver;
    private PluginCall bluetoothScanCall;
    private Runnable bluetoothScanTimeout;
    private WifiP2pManager wifiP2pManager;
    private WifiP2pManager.Channel wifiP2pChannel;
    private BroadcastReceiver wifiDirectReceiver;
    private PluginCall wifiDirectScanCall;
    private PluginCall wifiDirectConnectCall;
    private Runnable wifiDirectScanTimeout;
    private Runnable wifiDirectConnectTimeout;
    private BroadcastReceiver wifiScanReceiver;
    private PluginCall wifiScanCall;
    private Runnable wifiScanTimeout;
    private ConnectivityManager.NetworkCallback wifiNetworkCallback;
    private ConnectivityManager wifiConnectionManager;
    private PluginCall wifiNetworkCall;
    private boolean wifiDirectGroupFormed;
    private boolean wifiDirectReceiverRegistered;

    @PluginMethod
    public void requestBluetoothPermissions(PluginCall call) {
        String[] aliases = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            ? new String[] { "bluetoothScan", "bluetoothConnect", "bluetoothAdvertise" }
            : new String[] { "location" };
        requestPermissionForAliases(aliases, call, "bluetoothPermissionsResult");
    }

    @PermissionCallback
    private void bluetoothPermissionsResult(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            ? permissionGranted("bluetoothScan") && permissionGranted("bluetoothConnect") && permissionGranted("bluetoothAdvertise")
            : permissionGranted("location");
        permissionResult(call, granted);
    }

    @PluginMethod
    public void requestWifiScanPermissions(PluginCall call) {
        requestPermissionForAlias("location", call, "wifiScanPermissionsResult");
    }

    @PermissionCallback
    private void wifiScanPermissionsResult(PluginCall call) {
        permissionResult(call, permissionGranted("location"));
    }

    @PluginMethod
    public void requestWifiDirectPermissions(PluginCall call) {
        String alias = Build.VERSION.SDK_INT >= 33 ? "nearbyWifi" : "location";
        requestPermissionForAlias(alias, call, "wifiDirectPermissionsResult");
    }

    @PermissionCallback
    private void wifiDirectPermissionsResult(PluginCall call) {
        String alias = Build.VERSION.SDK_INT >= 33 ? "nearbyWifi" : "location";
        permissionResult(call, permissionGranted(alias));
    }

    @PluginMethod
    public void startBluetoothScan(PluginCall call) {
        if (!hasBluetoothPermissions()) {
            call.reject("PERMISSION_DENIED");
            return;
        }
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null) {
            resolveBluetoothScan(call, false, false, new JSArray());
            return;
        }
        if (!adapter.isEnabled()) {
            resolveBluetoothScan(call, true, false, new JSArray());
            return;
        }

        Intent discoverable = new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE);
        discoverable.putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 180);
        startActivityForResult(call, discoverable, "onBluetoothDiscoverableResult");
    }

    @ActivityCallback
    private void onBluetoothDiscoverableResult(PluginCall call, ActivityResult result) {
        if (result.getResultCode() <= 0) {
            call.reject("DISCOVERABILITY_DECLINED");
            return;
        }
        beginBluetoothDiscovery(call);
    }

    private void beginBluetoothDiscovery(PluginCall call) {
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            resolveBluetoothScan(call, adapter != null, false, new JSArray());
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S && !isLocationEnabled()) {
            call.reject("LOCATION_DISABLED");
            return;
        }
        stopBluetoothDiscovery();
        discoveredBluetoothDevices.clear();
        bluetoothScanCall = call;
        if (!startBluetoothServer()) {
            bluetoothScanCall = null;
            call.reject("BLUETOOTH_SERVER_UNAVAILABLE");
            return;
        }

        bluetoothReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                String action = intent.getAction();
                if (BluetoothDevice.ACTION_FOUND.equals(action)) {
                    BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
                    if (device != null) discoveredBluetoothDevices.put(device.getAddress(), device);
                } else if (BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(action)) {
                    finishBluetoothDiscovery();
                }
            }
        };
        IntentFilter filter = new IntentFilter(BluetoothDevice.ACTION_FOUND);
        filter.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
        ContextCompat.registerReceiver(getContext(), bluetoothReceiver, filter, ContextCompat.RECEIVER_EXPORTED);
        boolean discoveryStarted;
        try {
            discoveryStarted = adapter.startDiscovery();
        } catch (SecurityException error) {
            bluetoothScanCall = null;
            stopBluetoothDiscovery();
            call.reject("PERMISSION_DENIED", error);
            return;
        }
        if (!discoveryStarted) {
            bluetoothScanCall = null;
            stopBluetoothDiscovery();
            call.reject("BLUETOOTH_SCAN_UNAVAILABLE");
            return;
        }
        bluetoothScanTimeout = this::finishBluetoothDiscovery;
        handler.postDelayed(bluetoothScanTimeout, 20000);
    }

    private void finishBluetoothDiscovery() {
        if (bluetoothScanTimeout != null) {
            handler.removeCallbacks(bluetoothScanTimeout);
            bluetoothScanTimeout = null;
        }
        if (bluetoothReceiver != null) {
            try {
                getContext().unregisterReceiver(bluetoothReceiver);
            } catch (IllegalArgumentException ignored) {
                // The receiver may already have been unregistered after a scan timeout.
            }
            bluetoothReceiver = null;
        }
        PluginCall call = bluetoothScanCall;
        bluetoothScanCall = null;
        if (call != null) {
            JSArray devices = new JSArray();
            for (BluetoothDevice device : discoveredBluetoothDevices.values()) {
                JSObject item = new JSObject();
                item.put("address", device.getAddress());
                item.put("name", safeBluetoothName(device));
                addToArray(devices, item);
            }
            resolveBluetoothScan(call, true, true, devices);
        }
    }

    private void stopBluetoothDiscovery() {
        if (bluetoothScanTimeout != null) {
            handler.removeCallbacks(bluetoothScanTimeout);
            bluetoothScanTimeout = null;
        }
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter != null && hasBluetoothPermissions()) {
            try {
                if (adapter.isDiscovering()) adapter.cancelDiscovery();
            } catch (SecurityException ignored) {
                // Permission may have been revoked while the scan was running.
            }
        }
        if (bluetoothReceiver != null) {
            try {
                getContext().unregisterReceiver(bluetoothReceiver);
            } catch (IllegalArgumentException ignored) {
                // The receiver may already have been removed by Android.
            }
            bluetoothReceiver = null;
        }
        if (bluetoothScanCall != null) {
            bluetoothScanCall.reject("SCAN_CANCELLED");
            bluetoothScanCall = null;
        }
    }

    @PluginMethod
    public void connectBluetooth(PluginCall call) {
        if (!hasBluetoothPermissions()) {
            call.reject("PERMISSION_DENIED");
            return;
        }
        BluetoothAdapter adapter = getBluetoothAdapter();
        String address = call.getString("address");
        if (adapter == null || !adapter.isEnabled()) {
            call.reject("BLUETOOTH_DISABLED");
            return;
        }
        if (address == null || address.isEmpty()) {
            call.reject("DEVICE_REQUIRED");
            return;
        }
        BluetoothDevice device;
        try {
            device = adapter.getRemoteDevice(address);
        } catch (IllegalArgumentException error) {
            call.reject("DEVICE_NOT_FOUND");
            return;
        }

        bluetoothExecutor.execute(() -> {
            BluetoothSocket socket = null;
            try {
                adapter.cancelDiscovery();
                socket = device.createRfcommSocketToServiceRecord(SERIAL_UUID);
                socket.connect();
                closeBluetoothSocket();
                bluetoothSocket = socket;
                JSObject result = new JSObject();
                result.put("connected", socket.isConnected());
                result.put("name", safeBluetoothName(device));
                call.resolve(result);
                notifyBluetoothConnection(true, safeBluetoothName(device));
            } catch (IOException | SecurityException error) {
                closeQuietly(socket);
                call.reject("CONNECTION_FAILED", error);
            }
        });
    }

    private boolean startBluetoothServer() {
        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null || !adapter.isEnabled() || bluetoothServerSocket != null) return true;
        try {
            bluetoothServerSocket = adapter.listenUsingRfcommWithServiceRecord("CarNest", SERIAL_UUID);
        } catch (IOException | SecurityException error) {
            return false;
        }
        bluetoothServerExecutor.execute(() -> {
            while (bluetoothServerSocket != null) {
                try {
                    BluetoothSocket accepted = bluetoothServerSocket.accept();
                    if (accepted != null) {
                        closeBluetoothSocket();
                        bluetoothSocket = accepted;
                        notifyBluetoothConnection(true, safeBluetoothName(accepted.getRemoteDevice()));
                    }
                } catch (IOException | SecurityException error) {
                    break;
                }
            }
        });
        return true;
    }

    @PluginMethod
    public void disconnectBluetooth(PluginCall call) {
        stopBluetoothDiscovery();
        closeBluetoothSocket();
        if (bluetoothServerSocket != null) {
            try {
                bluetoothServerSocket.close();
            } catch (IOException ignored) {
                // Closing the server socket is best-effort during disconnect.
            }
            bluetoothServerSocket = null;
        }
        call.resolve();
        notifyBluetoothConnection(false, "");
    }

    @PluginMethod
    public void scanWifiNetworks(PluginCall call) {
        if (!hasLocationPermission()) {
            call.reject("PERMISSION_DENIED");
            return;
        }
        WifiManager wifi = getContext().getApplicationContext().getSystemService(WifiManager.class);
        if (wifi == null) {
            JSObject result = new JSObject();
            result.put("available", false);
            result.put("enabled", false);
            result.put("networks", new JSArray());
            call.resolve(result);
            return;
        }
        if (!wifi.isWifiEnabled()) {
            JSObject result = new JSObject();
            result.put("available", true);
            result.put("enabled", false);
            result.put("networks", new JSArray());
            call.resolve(result);
            return;
        }
        if (!isLocationEnabled()) {
            call.reject("LOCATION_DISABLED");
            return;
        }
        wifiScanCall = call;
        wifiScanReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                boolean updated = intent.getBooleanExtra(WifiManager.EXTRA_RESULTS_UPDATED, false);
                finishWifiScan(wifi, updated);
            }
        };
        ContextCompat.registerReceiver(
            getContext(),
            wifiScanReceiver,
            new IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION),
            ContextCompat.RECEIVER_EXPORTED
        );
        boolean scanStarted;
        try {
            scanStarted = wifi.startScan();
        } catch (SecurityException error) {
            getContext().unregisterReceiver(wifiScanReceiver);
            wifiScanReceiver = null;
            wifiScanCall = null;
            call.reject("PERMISSION_DENIED", error);
            return;
        }
        if (!scanStarted) {
            getContext().unregisterReceiver(wifiScanReceiver);
            wifiScanReceiver = null;
            wifiScanCall = null;
            call.reject("WIFI_SCAN_UNAVAILABLE");
            return;
        }
        wifiScanTimeout = () -> finishWifiScan(wifi, false);
        handler.postDelayed(wifiScanTimeout, 15000);
    }

    private void finishWifiScan(WifiManager wifi, boolean freshResults) {
        if (wifiScanReceiver != null) {
            try {
                getContext().unregisterReceiver(wifiScanReceiver);
            } catch (IllegalArgumentException ignored) {
                // Android may have removed a receiver while the scan was finishing.
            }
            wifiScanReceiver = null;
        }
        if (wifiScanTimeout != null) {
            handler.removeCallbacks(wifiScanTimeout);
            wifiScanTimeout = null;
        }
        PluginCall call = wifiScanCall;
        wifiScanCall = null;
        if (call == null) return;
        if (!freshResults) {
            call.reject("WIFI_SCAN_TIMEOUT");
            return;
        }

        JSArray networks = new JSArray();
        try {
            Map<String, ScanResult> unique = new HashMap<>();
            for (ScanResult scan : wifi.getScanResults()) {
                if (scan.SSID != null && !scan.SSID.isEmpty()) unique.put(scan.SSID, scan);
            }
            for (ScanResult scan : unique.values()) {
                JSObject item = new JSObject();
                item.put("ssid", scan.SSID);
                item.put("bssid", scan.BSSID);
                item.put("signalLevel", WifiManager.calculateSignalLevel(scan.level, 5));
                item.put("requiresPassword", requiresPassword(scan.capabilities));
                item.put("security", securityType(scan.capabilities));
                addToArray(networks, item);
            }
        } catch (SecurityException error) {
            call.reject("PERMISSION_DENIED", error);
            return;
        }
        JSObject result = new JSObject();
        result.put("available", true);
        result.put("enabled", wifi.isWifiEnabled());
        result.put("networks", networks);
        call.resolve(result);
    }

    @PluginMethod
    public void scanWifiDirect(PluginCall call) {
        if (!hasWifiDirectPermission()) {
            call.reject("PERMISSION_DENIED");
            return;
        }
        WifiManager wifi = getContext().getApplicationContext().getSystemService(WifiManager.class);
        WifiP2pManager manager = getContext().getSystemService(WifiP2pManager.class);
        if (manager == null || !getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_WIFI_DIRECT)) {
            resolveWifiDirectScan(call, false, false, new JSArray());
            return;
        }
        if (wifi == null) {
            resolveWifiDirectScan(call, false, false, new JSArray());
            return;
        }
        if (!wifi.isWifiEnabled()) {
            resolveWifiDirectScan(call, true, false, new JSArray());
            return;
        }
        if (Build.VERSION.SDK_INT < 33 && !isLocationEnabled()) {
            call.reject("LOCATION_DISABLED");
            return;
        }
        ensureWifiDirectChannel(manager);
        if (wifiP2pChannel == null) {
            call.reject("WIFI_DIRECT_UNAVAILABLE");
            return;
        }
        registerWifiDirectReceiver();
        if (wifiDirectScanTimeout != null) handler.removeCallbacks(wifiDirectScanTimeout);
        if (wifiDirectScanCall != null) wifiDirectScanCall.reject("SCAN_CANCELLED");
        wifiDirectScanCall = call;
        try {
            manager.discoverPeers(wifiP2pChannel, new WifiP2pManager.ActionListener() {
                @Override
                public void onSuccess() {
                    wifiDirectScanTimeout = () -> requestWifiDirectPeers();
                    handler.postDelayed(wifiDirectScanTimeout, 12000);
                }

                @Override
                public void onFailure(int reason) {
                    PluginCall pending = wifiDirectScanCall;
                    wifiDirectScanCall = null;
                    if (pending != null) pending.reject("WIFI_DIRECT_SCAN_FAILED");
                }
            });
        } catch (SecurityException error) {
            wifiDirectScanCall = null;
            call.reject("PERMISSION_DENIED", error);
        }
    }

    private void requestWifiDirectPeers() {
        if (wifiP2pManager == null || wifiP2pChannel == null || wifiDirectScanCall == null) return;
        try {
            wifiP2pManager.requestPeers(wifiP2pChannel, peers -> {
                PluginCall call = wifiDirectScanCall;
                wifiDirectScanCall = null;
                wifiDirectScanTimeout = null;
                if (call == null) return;
                JSArray devices = new JSArray();
                for (WifiP2pDevice device : peers.getDeviceList()) {
                    JSObject item = new JSObject();
                    item.put("address", device.deviceAddress);
                    item.put("name", device.deviceName);
                    addToArray(devices, item);
                }
                resolveWifiDirectScan(call, true, true, devices);
            });
        } catch (SecurityException error) {
            PluginCall pending = wifiDirectScanCall;
            wifiDirectScanCall = null;
            if (pending != null) pending.reject("PERMISSION_DENIED", error);
        }
    }

    @PluginMethod
    public void connectWifiDirect(PluginCall call) {
        String address = call.getString("address");
        if (address == null || address.isEmpty()) {
            call.reject("DEVICE_REQUIRED");
            return;
        }
        if (!hasWifiDirectPermission()) {
            call.reject("PERMISSION_DENIED");
            return;
        }
        WifiP2pManager manager = getContext().getSystemService(WifiP2pManager.class);
        WifiManager wifi = getContext().getApplicationContext().getSystemService(WifiManager.class);
        if (manager == null || !getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_WIFI_DIRECT)) {
            call.reject("WIFI_DIRECT_UNAVAILABLE");
            return;
        }
        if (wifi == null) {
            call.reject("WIFI_UNAVAILABLE");
            return;
        }
        if (!wifi.isWifiEnabled()) {
            call.reject("WIFI_DISABLED");
            return;
        }
        ensureWifiDirectChannel(manager);
        if (wifiP2pChannel == null) {
            call.reject("WIFI_DIRECT_UNAVAILABLE");
            return;
        }
        registerWifiDirectReceiver();
        if (wifiDirectConnectTimeout != null) handler.removeCallbacks(wifiDirectConnectTimeout);
        if (wifiDirectConnectCall != null) wifiDirectConnectCall.reject("CONNECTION_CANCELLED");
        wifiDirectConnectCall = call;
        WifiP2pConfig config = new WifiP2pConfig();
        config.deviceAddress = address;
        try {
            manager.connect(wifiP2pChannel, config, new WifiP2pManager.ActionListener() {
                @Override
                public void onSuccess() {
                    wifiDirectConnectTimeout = () -> {
                        PluginCall pending = wifiDirectConnectCall;
                        wifiDirectConnectCall = null;
                        if (pending != null) pending.reject("CONNECTION_TIMEOUT");
                    };
                    handler.postDelayed(wifiDirectConnectTimeout, 45000);
                }

                @Override
                public void onFailure(int reason) {
                    PluginCall pending = wifiDirectConnectCall;
                    wifiDirectConnectCall = null;
                    if (pending != null) pending.reject("CONNECTION_FAILED");
                }
            });
        } catch (SecurityException error) {
            wifiDirectConnectCall = null;
            call.reject("PERMISSION_DENIED", error);
        }
    }

    @PluginMethod
    public void disconnectWifiDirect(PluginCall call) {
        if (!hasWifiDirectPermission()) {
            call.reject("PERMISSION_DENIED");
            return;
        }
        if (wifiP2pManager == null || wifiP2pChannel == null) {
            call.resolve();
            return;
        }
        if (wifiDirectConnectTimeout != null) handler.removeCallbacks(wifiDirectConnectTimeout);
        boolean connecting = wifiDirectConnectCall != null;
        if (wifiDirectConnectCall != null) {
            wifiDirectConnectCall.reject("CONNECTION_CANCELLED");
            wifiDirectConnectCall = null;
        }
        if (!connecting && !wifiDirectGroupFormed) {
            call.resolve();
            return;
        }
        if (connecting) {
            try {
                wifiP2pManager.cancelConnect(wifiP2pChannel, new WifiP2pManager.ActionListener() {
                    @Override
                    public void onSuccess() {
                        call.resolve();
                        notifyWifiDirectConnection(false);
                    }

                    @Override
                    public void onFailure(int reason) {
                        removeWifiDirectGroup(call);
                    }
                });
            } catch (SecurityException error) {
                call.reject("PERMISSION_DENIED", error);
            }
            return;
        }
        removeWifiDirectGroup(call);
    }

    private void removeWifiDirectGroup(PluginCall call) {
        try {
            wifiP2pManager.removeGroup(wifiP2pChannel, new WifiP2pManager.ActionListener() {
                @Override
                public void onSuccess() {
                    wifiDirectGroupFormed = false;
                    call.resolve();
                    notifyWifiDirectConnection(false);
                }

                @Override
                public void onFailure(int reason) {
                    call.reject("DISCONNECT_FAILED");
                }
            });
        } catch (SecurityException error) {
            call.reject("PERMISSION_DENIED", error);
        }
    }

    @PluginMethod
    public void connectWifiNetwork(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29) {
            call.reject("WIFI_NETWORK_REQUEST_UNSUPPORTED");
            return;
        }
        String ssid = call.getString("ssid");
        String security = call.getString("security", "open");
        String password = call.getString("password", "");
        if (ssid == null || ssid.isEmpty()) {
            call.reject("NETWORK_REQUIRED");
            return;
        }
        if (!hasLocationPermission()) {
            call.reject("PERMISSION_DENIED");
            return;
        }
        if ("wep".equals(security) || "eap".equals(security) || "wpa1".equals(security)) {
            call.reject("UNSUPPORTED_WIFI_SECURITY");
            return;
        }
        WifiManager wifi = getContext().getApplicationContext().getSystemService(WifiManager.class);
        if (wifi == null || !wifi.isWifiEnabled()) {
            call.reject("WIFI_DISABLED");
            return;
        }
        try {
            WifiNetworkSpecifier.Builder specifier = new WifiNetworkSpecifier.Builder().setSsid(ssid);
            if ("wpa3".equals(security)) {
                specifier.setWpa3Passphrase(password);
            } else if ("wpa2".equals(security)) {
                specifier.setWpa2Passphrase(password);
            }
            NetworkRequest request = new NetworkRequest.Builder()
                .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .setNetworkSpecifier(specifier.build())
                .build();
            ConnectivityManager connectivity = getContext().getSystemService(ConnectivityManager.class);
            if (connectivity == null) {
                call.reject("WIFI_NETWORK_REQUEST_UNSUPPORTED");
                return;
            }
            if (wifiNetworkCallback != null) {
                connectivity.unregisterNetworkCallback(wifiNetworkCallback);
                wifiNetworkCallback = null;
                if (wifiNetworkCall != null) wifiNetworkCall.reject("CONNECTION_CANCELLED");
            }
            wifiConnectionManager = connectivity;
            wifiNetworkCall = call;
            wifiNetworkCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    JSObject result = new JSObject();
                    result.put("connected", true);
                    call.resolve(result);
                    wifiNetworkCall = null;
                    JSObject event = new JSObject();
                    event.put("connected", true);
                    notifyListeners("wifiNetworkConnection", event);
                }

                @Override
                public void onUnavailable() {
                    call.reject("CONNECTION_UNAVAILABLE");
                    wifiNetworkCall = null;
                    wifiNetworkCallback = null;
                }

                @Override
                public void onLost(Network network) {
                    JSObject event = new JSObject();
                    event.put("connected", false);
                    notifyListeners("wifiNetworkConnection", event);
                    wifiNetworkCall = null;
                    wifiNetworkCallback = null;
                }
            };
            connectivity.requestNetwork(request, wifiNetworkCallback);
        } catch (IllegalArgumentException | SecurityException error) {
            wifiNetworkCall = null;
            wifiNetworkCallback = null;
            call.reject("CONNECTION_REJECTED", error);
        }
    }

    private void ensureWifiDirectChannel(WifiP2pManager manager) {
        if (wifiP2pManager == manager && wifiP2pChannel != null) return;
        wifiP2pManager = manager;
        wifiP2pChannel = manager.initialize(getContext(), Looper.getMainLooper(), () -> wifiP2pChannel = null);
    }

    private void registerWifiDirectReceiver() {
        if (wifiDirectReceiverRegistered) return;
        wifiDirectReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                String action = intent.getAction();
                if (WifiP2pManager.WIFI_P2P_PEERS_CHANGED_ACTION.equals(action) && wifiDirectScanCall != null) {
                    if (wifiDirectScanTimeout != null) handler.removeCallbacks(wifiDirectScanTimeout);
                    wifiDirectScanTimeout = () -> requestWifiDirectPeers();
                    handler.postDelayed(wifiDirectScanTimeout, 12000);
                } else if (WifiP2pManager.WIFI_P2P_CONNECTION_CHANGED_ACTION.equals(action)) {
                    if (wifiP2pManager != null && wifiP2pChannel != null) {
                        wifiP2pManager.requestConnectionInfo(wifiP2pChannel, CarNestConnectivityPlugin.this::onWifiDirectConnectionInfo);
                    }
                }
            }
        };
        IntentFilter filter = new IntentFilter(WifiP2pManager.WIFI_P2P_PEERS_CHANGED_ACTION);
        filter.addAction(WifiP2pManager.WIFI_P2P_CONNECTION_CHANGED_ACTION);
        ContextCompat.registerReceiver(getContext(), wifiDirectReceiver, filter, ContextCompat.RECEIVER_EXPORTED);
        wifiDirectReceiverRegistered = true;
    }

    private void onWifiDirectConnectionInfo(WifiP2pInfo info) {
        wifiDirectGroupFormed = info.groupFormed;
        if (info.groupFormed) {
            PluginCall call = wifiDirectConnectCall;
            wifiDirectConnectCall = null;
            if (wifiDirectConnectTimeout != null) {
                handler.removeCallbacks(wifiDirectConnectTimeout);
                wifiDirectConnectTimeout = null;
            }
            if (call != null) {
                JSObject result = new JSObject();
                result.put("connected", true);
                result.put("groupOwner", info.isGroupOwner);
                result.put("groupOwnerAddress", info.groupOwnerAddress == null ? "" : info.groupOwnerAddress.getHostAddress());
                call.resolve(result);
            }
            notifyWifiDirectConnection(true);
        } else {
            notifyWifiDirectConnection(false);
        }
    }

    private void notifyWifiDirectConnection(boolean connected) {
        JSObject event = new JSObject();
        event.put("connected", connected);
        notifyListeners("wifiDirectConnection", event);
    }

    private void notifyBluetoothConnection(boolean connected, String name) {
        JSObject event = new JSObject();
        event.put("connected", connected);
        event.put("name", name);
        getActivity().runOnUiThread(() -> notifyListeners("bluetoothConnection", event));
    }

    private BluetoothAdapter getBluetoothAdapter() {
        if (bluetoothAdapter == null) {
            BluetoothManager manager = getContext().getSystemService(BluetoothManager.class);
            bluetoothAdapter = manager == null ? null : manager.getAdapter();
        }
        return bluetoothAdapter;
    }

    private boolean hasBluetoothPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return permissionGranted("bluetoothScan") && permissionGranted("bluetoothConnect") && permissionGranted("bluetoothAdvertise");
        }
        return hasLocationPermission();
    }

    private boolean hasWifiDirectPermission() {
        return Build.VERSION.SDK_INT >= 33 ? permissionGranted("nearbyWifi") : hasLocationPermission();
    }

    private boolean hasLocationPermission() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isLocationEnabled() {
        if (Build.VERSION.SDK_INT < 28) {
            LocationManager location = getContext().getSystemService(LocationManager.class);
            return location != null && (
                location.isProviderEnabled(LocationManager.GPS_PROVIDER) ||
                location.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
            );
        }
        LocationManager location = getContext().getSystemService(LocationManager.class);
        return location == null || location.isLocationEnabled();
    }

    private boolean permissionGranted(String alias) {
        return getPermissionState(alias) == PermissionState.GRANTED;
    }

    private void permissionResult(PluginCall call, boolean granted) {
        JSObject result = new JSObject();
        result.put("granted", granted);
        call.resolve(result);
    }

    private void resolveBluetoothScan(PluginCall call, boolean available, boolean enabled, JSArray devices) {
        JSObject result = new JSObject();
        result.put("available", available);
        result.put("enabled", enabled);
        result.put("devices", devices);
        call.resolve(result);
    }

    private void resolveWifiDirectScan(PluginCall call, boolean available, boolean enabled, JSArray devices) {
        JSObject result = new JSObject();
        result.put("available", available);
        result.put("enabled", enabled);
        result.put("devices", devices);
        call.resolve(result);
    }

    private String safeBluetoothName(BluetoothDevice device) {
        try {
            String name = device.getName();
            return name == null ? "" : name;
        } catch (SecurityException error) {
            return "";
        }
    }

    private boolean requiresPassword(String capabilities) {
        String caps = capabilities.toUpperCase();
        return caps.contains("WEP") || caps.contains("PSK") || caps.contains("EAP") || caps.contains("SAE");
    }

    private String securityType(String capabilities) {
        String caps = capabilities.toUpperCase();
        if (caps.contains("SAE")) return "wpa3";
        if (caps.contains("PSK")) return caps.contains("RSN") || caps.contains("WPA2") ? "wpa2" : "wpa1";
        if (caps.contains("WEP")) return "wep";
        if (caps.contains("EAP")) return "eap";
        return "open";
    }

    private void addToArray(JSArray array, JSObject item) {
        try {
            array.put(item);
        } catch (JSONException error) {
            throw new IllegalStateException("Could not serialize connectivity result.", error);
        }
    }

    private void closeBluetoothSocket() {
        BluetoothSocket socket = bluetoothSocket;
        bluetoothSocket = null;
        closeQuietly(socket);
    }

    private void closeQuietly(BluetoothSocket socket) {
        if (socket == null) return;
        try {
            socket.close();
        } catch (IOException ignored) {
            // Socket cleanup is best-effort after a failed connection.
        }
    }

    @Override
    protected void handleOnDestroy() {
        stopBluetoothDiscovery();
        closeBluetoothSocket();
        if (bluetoothServerSocket != null) {
            try {
                bluetoothServerSocket.close();
            } catch (IOException ignored) {
                // Socket cleanup is best-effort when the host activity is destroyed.
            }
            bluetoothServerSocket = null;
        }
        if (wifiDirectReceiverRegistered && wifiDirectReceiver != null) {
            getContext().unregisterReceiver(wifiDirectReceiver);
            wifiDirectReceiverRegistered = false;
        }
        if (wifiNetworkCallback != null && wifiConnectionManager != null) {
            wifiConnectionManager.unregisterNetworkCallback(wifiNetworkCallback);
            wifiNetworkCallback = null;
        }
        if (wifiScanCall != null) finishWifiScan(getContext().getSystemService(WifiManager.class), false);
        bluetoothExecutor.shutdownNow();
        bluetoothServerExecutor.shutdownNow();
        super.handleOnDestroy();
    }
}
