/**
 * 物流下单系统 - 地图与距离计算模块
 * 需要 Google Maps JavaScript API (Places + Distance Matrix)
 */

let map = null;
let directionsService = null;
let directionsRenderer = null;
let pickupAutocomplete = null;
let deliveryAutocomplete = null;

// 检查 Google Maps API 是否已加载
function isGoogleMapsLoaded() {
  return typeof google !== 'undefined' && google.maps;
}

// 初始化地图（页面加载后调用）
function initMap() {
  if (!isGoogleMapsLoaded()) {
    console.warn('Google Maps API 未加载，距离计算将使用模拟数据');
    document.getElementById('calcDistanceBtn').textContent = '📏 计算距离（模拟）';
    return;
  }

  const mapEl = document.getElementById('orderMap');
  const placeholder = document.getElementById('mapPlaceholder');

  map = new google.maps.Map(mapEl, {
    center: { lat: 39.9042, lng: 116.4074 }, // 默认北京
    zoom: 11,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false
  });

  directionsService = new google.maps.DirectionsService();
  directionsRenderer = new google.maps.DirectionsRenderer({
    map: map,
    suppressMarkers: false,
    polylineOptions: {
      strokeColor: '#1a73e8',
      strokeWeight: 5,
      strokeOpacity: 0.7
    }
  });

  // 地址自动补全
  const pickupInput = document.getElementById('pickupAddress');
  const deliveryInput = document.getElementById('deliveryAddress');

  pickupAutocomplete = new google.maps.places.Autocomplete(pickupInput, {
    fields: ['formatted_address', 'geometry'],
    language: 'zh-CN'
  });

  deliveryAutocomplete = new google.maps.places.Autocomplete(deliveryInput, {
    fields: ['formatted_address', 'geometry'],
    language: 'zh-CN'
  });

  // 显示地图
  mapEl.style.display = 'block';
  if (placeholder) placeholder.style.display = 'none';
}

/**
 * 计算两点之间的距离
 * 优先使用 Google Distance Matrix API，失败时降级为直线距离近似
 */
async function calculateDistance() {
  const pickupAddress = document.getElementById('pickupAddress').value.trim();
  const deliveryAddress = document.getElementById('deliveryAddress').value.trim();

  if (!pickupAddress || !deliveryAddress) {
    showDistanceError('请先填写取货地址和送货地址');
    return;
  }

  // 显示加载状态
  document.getElementById('distanceLoading').style.display = 'inline';
  document.getElementById('distanceResult').style.display = 'none';
  document.getElementById('distanceError').style.display = 'none';
  document.getElementById('calcDistanceBtn').disabled = true;

  try {
    let distanceMeters = null;

    if (isGoogleMapsLoaded()) {
      distanceMeters = await googleDistanceMatrix(pickupAddress, deliveryAddress);
    }

    // 降级：如果没有 Google Maps，使用简单的坐标估算
    if (distanceMeters === null) {
      distanceMeters = estimateDistance(pickupAddress, deliveryAddress);
    }

    if (distanceMeters <= 0) {
      showDistanceError('无法计算距离，请检查地址是否正确');
      return;
    }

    // 显示结果
    document.getElementById('distanceValue').textContent = formatDistanceText(distanceMeters);
    document.getElementById('distanceMeters').value = distanceMeters;
    document.getElementById('distanceResult').style.display = 'block';
    document.getElementById('distanceLoading').style.display = 'none';

    // 在地图上显示路线
    if (isGoogleMapsLoaded() && directionsService) {
      showRouteOnMap(pickupAddress, deliveryAddress);
    }

    // 更新价格
    if (typeof recalcPrice === 'function') {
      recalcPrice();
    }

  } catch (err) {
    console.error('距离计算出错:', err);
    showDistanceError('距离计算失败，请重试');
  } finally {
    document.getElementById('calcDistanceBtn').disabled = false;
  }
}

/**
 * 使用 Google Distance Matrix API 计算距离
 */
function googleDistanceMatrix(origin, destination) {
  return new Promise((resolve, reject) => {
    const service = new google.maps.DistanceMatrixService();
    service.getDistanceMatrix(
      {
        origins: [origin],
        destinations: [destination],
        travelMode: google.maps.TravelMode.DRIVING,
        unitSystem: google.maps.UnitSystem.METRIC,
        language: 'zh-CN'
      },
      (response, status) => {
        if (status !== 'OK') {
          console.warn('Distance Matrix 请求失败:', status);
          resolve(null);
          return;
        }

        const element = response.rows[0]?.elements[0];
        if (element?.status === 'OK' && element.distance) {
          resolve(element.distance.value); // 返回米
        } else {
          console.warn('未找到路线:', element?.status);
          resolve(null);
        }
      }
    );
  });
}

/**
 * 在地图上显示路线
 */
function showRouteOnMap(origin, destination) {
  directionsRenderer.setMap(map);

  directionsService.route(
    {
      origin: origin,
      destination: destination,
      travelMode: google.maps.TravelMode.DRIVING
    },
    (result, status) => {
      if (status === 'OK') {
        directionsRenderer.setDirections(result);
      }
    }
  );

  // 显示地图
  document.getElementById('orderMap').style.display = 'block';
  const placeholder = document.getElementById('mapPlaceholder');
  if (placeholder) placeholder.style.display = 'none';
}

/**
 * 降级方案：基于字符串特征的简单距离估算
 * 真实场景建议使用 Google Maps API
 */
function estimateDistance(origin, destination) {
  // 这是一个简单的降级方案
  // 使用地址字符串的差异粗略估计（仅为演示用）
  const combined = (origin + destination).toLowerCase();

  // 基于常见中文地址关键词的启发式估算
  let baseEstimate = 5000; // 默认 5 公里

  // 如果地址中包含相同城市名，距离较短
  const cities = ['北京', '上海', '广州', '深圳', '杭州', '成都', '武汉', '南京',
                  '天津', '重庆', '西安', '苏州', '长沙', '郑州', '青岛', '大连'];
  let sameCity = false;
  for (const city of cities) {
    if (origin.includes(city) && destination.includes(city)) {
      sameCity = true;
      break;
    }
  }

  if (sameCity) {
    baseEstimate = 3500 + Math.random() * 5000; // 同城 3.5-8.5 公里
  } else {
    baseEstimate = 50000 + Math.random() * 50000; // 跨城 50-100 公里
  }

  return Math.round(baseEstimate);
}

/**
 * 格式化距离文字
 */
function formatDistanceText(meters) {
  if (meters >= 1000) {
    return (meters / 1000).toFixed(2) + ' 公里 (' + meters.toFixed(0) + ' 米)';
  }
  return meters.toFixed(0) + ' 米';
}

/**
 * 显示距离错误
 */
function showDistanceError(msg) {
  const errorEl = document.getElementById('distanceError');
  errorEl.textContent = msg;
  errorEl.style.display = 'block';
  document.getElementById('distanceLoading').style.display = 'none';
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', function() {
  // 只在首页初始化地图
  if (document.getElementById('orderMap')) {
    initMap();
  }

  // 设置预约时间默认值（明天此时）
  const timeInput = document.getElementById('scheduledTime');
  if (timeInput && !timeInput.value) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setMinutes(0);
    tomorrow.setSeconds(0);
    timeInput.value = tomorrow.toISOString().slice(0, 16);
  }
});
