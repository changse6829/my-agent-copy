/*
 * 동선·구간별 교통편 로직
 *
 * 입력:
 * {
 *   departure: "집",
 *   selectedCategories: ["restaurant", "cafe", "bar", "play"],
 *   placesByCategory: {
 *     restaurant: [{ id, name, address, fromStartMin, x, y }],
 *     cafe: [...],
 *     bar: [...],
 *     play: [...]
 *   }
 * }
 *
 * 각 장소는 fromStartMin(출발지에서 첫 장소까지의 분)과
 * x/y(km 좌표) 또는 lat/lng(도 좌표)를 가져야 해요.
 * 출력은 선택한 카테고리마다 한 곳씩 넣은 동선과 구간별 교통편이에요.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.RouteLogic = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var FIRST_SEGMENT_MAX_MIN = 90;
  var INTER_PLACE_MAX_KM = 1;
  var WALK_SPEED_KMH = 4;
  var FIRST_SEGMENT_WALK_MAX_MIN = 20;
  var EPSILON_KM = 0.0001;

  var CATEGORY_LABELS = {
    restaurant: "식당",
    cafe: "카페",
    bar: "요리주점(술집)",
    play: "놀거리"
  };

  function categoryLabel(id) {
    return CATEGORY_LABELS[id] || id;
  }

  function isNumber(value) {
    return typeof value === "number" && isFinite(value);
  }

  function toRad(degrees) {
    return degrees * Math.PI / 180;
  }

  function round2(value) {
    return Math.round(value * 100) / 100;
  }

  function distanceKm(a, b) {
    if (!a || !b) return NaN;
    if (isNumber(a.lat) && isNumber(a.lng) && isNumber(b.lat) && isNumber(b.lng)) {
      var R = 6371;
      var dLat = toRad(b.lat - a.lat);
      var dLng = toRad(b.lng - a.lng);
      var lat1 = toRad(a.lat);
      var lat2 = toRad(b.lat);
      var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
      return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
    }
    if (isNumber(a.x) && isNumber(a.y) && isNumber(b.x) && isNumber(b.y)) {
      var dx = a.x - b.x;
      var dy = a.y - b.y;
      return Math.sqrt(dx * dx + dy * dy);
    }
    return NaN;
  }

  function normalizeInput(input) {
    var placesByCategory = input && input.placesByCategory;
    if (!placesByCategory && input && Array.isArray(input.places)) {
      placesByCategory = {};
      input.places.forEach(function (place) {
        var cat = place.category || "other";
        if (!placesByCategory[cat]) placesByCategory[cat] = [];
        placesByCategory[cat].push(place);
      });
    }
    return {
      departure: (input && input.departure) || "출발 위치",
      selectedCategories: (input && input.selectedCategories || []).slice(),
      placesByCategory: placesByCategory || {}
    };
  }

  function firstSegmentMinutes(place) {
    return isNumber(place && place.fromStartMin) ? place.fromStartMin : NaN;
  }

  function hasDistance(place) {
    return isNumber(distanceKm(place, place));
  }

  function buildSegments(places, departure) {
    var segments = [];
    if (!places.length) return segments;

    var first = places[0];
    var firstMinutes = firstSegmentMinutes(first);
    var firstDistance = distanceKm(departure, first);
    segments.push({
      index: 1,
      from: departure,
      to: first,
      mode: firstMinutes <= FIRST_SEGMENT_WALK_MAX_MIN ? "도보" : "버스",
      minutes: isNumber(firstMinutes) ? Math.round(firstMinutes) : null,
      distanceKm: isNumber(firstDistance) ? round2(firstDistance) : null,
      constraint: "first_segment_90",
      passed: isNumber(firstMinutes) && firstMinutes <= FIRST_SEGMENT_MAX_MIN
    });

    for (var i = 1; i < places.length; i++) {
      var prev = places[i - 1];
      var current = places[i];
      var km = distanceKm(prev, current);
      segments.push({
        index: i + 1,
        from: prev,
        to: current,
        mode: "도보",
        minutes: isNumber(km) ? Math.max(1, Math.ceil((km / WALK_SPEED_KMH) * 60)) : null,
        distanceKm: isNumber(km) ? round2(km) : null,
        constraint: "inter_place_1km",
        passed: isNumber(km) && km <= INTER_PLACE_MAX_KM + EPSILON_KM
      });
    }
    return segments;
  }

  function evaluateRoute(places, departure) {
    var segments = buildSegments(places, departure);
    var blocked = null;

    if (!segments.length) {
      return { valid: false, blockedCondition: "동선에 들어갈 장소가 없어요.", segments: segments };
    }
    if (!segments[0].passed) {
      blocked = "첫 구간(출발지→" + (segments[0].to.name || "첫 장소") + ")이 1시간 30분을 넘어요.";
    }
    if (!blocked) {
      for (var i = 1; i < segments.length; i++) {
        if (!segments[i].passed) {
          blocked = segments[i].distanceKm === null
            ? (segments[i].from.name || "직전 장소") + "→" + (segments[i].to.name || "다음 장소") + " 거리를 확인할 수 없어요."
            : (segments[i].from.name || "직전 장소") + "→" + (segments[i].to.name || "다음 장소") + " 구간이 " + segments[i].distanceKm + "km로 1km를 넘어요.";
          break;
        }
      }
    }

    return {
      valid: !blocked,
      blockedCondition: blocked,
      segments: segments,
      totalMinutes: segments.reduce(function (sum, s) { return sum + (s.minutes || 0); }, 0),
      totalDistanceKm: segments.reduce(function (sum, s) { return sum + (s.distanceKm || 0); }, 0)
    };
  }

  function buildRoutes(input) {
    var normalized = normalizeInput(input);
    var selected = normalized.selectedCategories;
    var placesByCategory = normalized.placesByCategory;
    var departure = normalized.departure;

    if (!selected.length) {
      return {
        status: "불통과",
        blockedCondition: "포함할 카테고리를 선택해 주세요.",
        selectedCategories: selected,
        routes: []
      };
    }

    var firstCat = selected[0];
    var firstCandidates = (placesByCategory[firstCat] || []).filter(function (place) {
      return isNumber(place.fromStartMin) && place.fromStartMin <= FIRST_SEGMENT_MAX_MIN && hasDistance(place);
    });
    if (!firstCandidates.length) {
      return {
        status: "불통과",
        blockedCondition: categoryLabel(firstCat) + " 카테고리에 1시간 30분 이내와 거리 정보를 가진 장소가 없어요.",
        selectedCategories: selected,
        routes: []
      };
    }

    for (var i = 1; i < selected.length; i++) {
      var cat = selected[i];
      var list = placesByCategory[cat] || [];
      if (!list.some(hasDistance)) {
        return {
          status: "불통과",
          blockedCondition: categoryLabel(cat) + " 카테고리에 거리 정보를 가진 장소가 없어요.",
          selectedCategories: selected,
          routes: []
        };
      }
    }

    var validRoutes = [];

    function extend(chain, depth) {
      if (depth === selected.length) {
        var result = evaluateRoute(chain, departure);
        if (result.valid) {
          result.places = chain;
          validRoutes.push(result);
        }
        return;
      }

      var nextCat = selected[depth];
      var candidates = placesByCategory[nextCat] || [];
      if (depth === 0) {
        candidates = candidates.filter(function (place) {
          return isNumber(place.fromStartMin) && place.fromStartMin <= FIRST_SEGMENT_MAX_MIN && hasDistance(place);
        });
      } else {
        var prev = chain[chain.length - 1];
        candidates = candidates.filter(function (place) {
          var km = distanceKm(prev, place);
          return isNumber(km) && km <= INTER_PLACE_MAX_KM + EPSILON_KM;
        });
      }
      candidates.forEach(function (place) {
        extend(chain.concat([place]), depth + 1);
      });
    }

    extend([], 0);

    if (!validRoutes.length) {
      var reachable = firstCandidates.slice();
      var blockedMessage = "선택한 카테고리 순서를 모두 이어가면서 기준을 만족하는 동선이 없어요.";
      for (var d = 1; d < selected.length; d++) {
        var nextCat = selected[d];
        var anyNext = false;
        var reachableNext = [];
        reachable.forEach(function (prev) {
          var nextCandidates = (placesByCategory[nextCat] || []).filter(function (place) {
            var km = distanceKm(prev, place);
            return isNumber(km) && km <= INTER_PLACE_MAX_KM + EPSILON_KM;
          });
          if (nextCandidates.length) {
            anyNext = true;
            nextCandidates.forEach(function (place) {
              if (reachableNext.indexOf(place) === -1) reachableNext.push(place);
            });
          }
        });
        if (!anyNext) {
          blockedMessage = categoryLabel(selected[d - 1]) + "에서 " + categoryLabel(nextCat) + "로 이어지는 장소가 1km를 넘어 동선을 만들 수 없어요.";
          break;
        }
        reachable = reachableNext;
      }
      return {
        status: "불통과",
        blockedCondition: blockedMessage,
        selectedCategories: selected,
        routes: []
      };
    }

    validRoutes.sort(function (a, b) {
      if (a.totalMinutes !== b.totalMinutes) return a.totalMinutes - b.totalMinutes;
      return a.totalDistanceKm - b.totalDistanceKm;
    });

    return {
      status: "통과",
      blockedCondition: null,
      selectedCategories: selected,
      routes: validRoutes
    };
  }

  var sampleInput = {
    departure: "집",
    selectedCategories: ["restaurant", "cafe", "bar", "play"],
    placesByCategory: {
      restaurant: [
        { id: 1, name: "성수 돈까스", address: "서울 성동구 성수동1가 123-4", fromStartMin: 35, x: 2.0, y: 1.0 },
        { id: 2, name: "망원 매운갈비", address: "서울 마포구 망원동 456-7", fromStartMin: 88, x: 4.5, y: 3.2 },
        { id: 3, name: "홍대 소고기국밥", address: "서울 마포구 홍문동 404-5", fromStartMin: 60, x: 3.0, y: 2.0 }
      ],
      cafe: [
        { id: 4, name: "연남 카페 온", address: "서울 서대문구 연남동 78-9", fromStartMin: 50, x: 2.3, y: 1.6 },
        { id: 5, name: "성수동 로스터스", address: "서울 성동구 성수동2가 303-1", fromStartMin: 40, x: 2.5, y: 1.2 },
        { id: 6, name: "합정 달콤한오후", address: "서울 마포구 합정동 121-4", fromStartMin: 72, x: 3.8, y: 2.6 }
      ],
      bar: [
        { id: 7, name: "이태원 와인바 달빛", address: "서울 용산구 이태원동 101-2", fromStartMin: 95, x: 5.0, y: 4.0 },
        { id: 8, name: "홍대 이자카야 유키", address: "서울 마포구 홍문동 303-2", fromStartMin: 70, x: 3.2, y: 2.1 }
      ],
      play: [
        { id: 9, name: "홍대 방탈출 카페인", address: "서울 마포구 홍문동 202-3", fromStartMin: 65, x: 3.5, y: 2.2 },
        { id: 10, name: "종로 보드게임 카페", address: "서울 종로구 종로1가 303-4", fromStartMin: 120, x: 6.0, y: 5.0 },
        { id: 11, name: "성수 보드게임 모두", address: "서울 성동구 성수동1가 404-8", fromStartMin: 48, x: 2.2, y: 1.3 }
      ]
    }
  };

  function runSelfTest() {
    var result = buildRoutes(sampleInput);
    var ok = result.status === "통과" && result.routes.length > 0;
    var firstRoute = result.routes && result.routes[0];
    if (firstRoute) {
      ok = ok && firstRoute.places.length === 4 &&
        firstRoute.segments.length === 4 &&
        firstRoute.segments.every(function (s) { return s.mode && s.minutes !== null; }) &&
        firstRoute.segments[0].passed &&
        firstRoute.segments.slice(1).every(function (s) { return s.passed; });
    }
    return { ok: ok, status: result.status, routeCount: result.routes ? result.routes.length : 0 };
  }

  return {
    FIRST_SEGMENT_MAX_MIN: FIRST_SEGMENT_MAX_MIN,
    INTER_PLACE_MAX_KM: INTER_PLACE_MAX_KM,
    CATEGORY_LABELS: CATEGORY_LABELS,
    buildRoute: buildRoutes,
    evaluateRoute: evaluateRoute,
    distanceKm: distanceKm,
    sampleInput: sampleInput,
    runSelfTest: runSelfTest
  };
});