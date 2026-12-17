(function (global) {
  var computerHostIp = '192.168.1.6';
  var hostname = global.location.hostname;
  var apiHost = global.carnestNativeConnectivity
    ? computerHostIp
    : hostname && hostname !== 'localhost' && hostname !== '127.0.0.1'
      ? hostname
      : '127.0.0.1';
  var apiOrigin = `http://${apiHost}:5080`;
  global.CARNEST_SYNC_ENDPOINT = `${apiOrigin}/api/records/sync`;
  global.CARNEST_WIFI_STATUS_ENDPOINT = `${apiOrigin}/api/network`;
  var hostRadioOrigin = global.carnestNativeConnectivity || global.location.protocol === 'file:'
    ? apiOrigin
    : `http://${hostname || '127.0.0.1'}:5080`;
  global.CARNEST_HOST_RADIO_ENDPOINT = `${hostRadioOrigin}/api/host`;
})(window);
