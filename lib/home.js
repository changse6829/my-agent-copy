const { getPlaces } = require('./naver');

async function getHome() {
  const lat = Number(process.env.HOME_LAT);
  const lng = Number(process.env.HOME_LNG);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };

  if (process.env.HOME_LINK) {
    const places = await getPlaces(process.env.HOME_LINK);
    if (places.length === 0) throw new Error('집 링크에서 장소를 찾지 못했어요.');
    return { lat: places[0].lat, lng: places[0].lng };
  }
  throw new Error('HOME_LAT/HOME_LNG 또는 HOME_LINK를 설정해 주세요.');
}

module.exports = { getHome };