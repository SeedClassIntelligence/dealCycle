// ══════════════════════════════════════════════════════════════
// services/parcelIntelligence.js
// Free Public Government GIS & Entitlement Lookup Engine:
//   1. US Census Geocoder (Address -> Lat/Lon + Census Tract FIPS)
//   2. HUD Qualified Census Tract (QCT) & Difficult Development Area (DDA) -> 130% LIHTC Basis Boost
//   3. FEMA National Flood Hazard Layer (NFHL) -> Flood Zone (Zone X, AE, A, etc.)
//   4. HUD Qualified Opportunity Zone (OZ)
// Zero paid API keys required — resilient timeouts with graceful partial results.
// ══════════════════════════════════════════════════════════════

async function fetchJsonWithTimeout(url, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'DealCycle-OS/1.0' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function geocodeAddress(address) {
  const encoded = encodeURIComponent(address);
  // 1. US Census Geocoder (returns exact lat/lon + Census Tract FIPS)
  const censusUrl = `https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress?address=${encoded}&benchmark=Public_AR_Current&vintage=Current_Current&format=json`;
  const censusData = await fetchJsonWithTimeout(censusUrl, 7000);
  const match = censusData?.result?.addressMatches?.[0];
  if (match?.coordinates) {
    const tract = match.geographies?.['Census Tracts']?.[0];
    const county = match.geographies?.Counties?.[0];
    return {
      matchedAddress: match.matchedAddress || address,
      lat: Number(match.coordinates.y),
      lon: Number(match.coordinates.x),
      geoid: tract?.GEOID || null,
      tractName: tract?.NAME || null,
      countyName: county?.NAME || null,
      stateFips: tract?.STATE || null,
      source: 'US Census Bureau Geocoder',
    };
  }

  // 2. OpenStreetMap Nominatim fallback for partial/non-standard addresses
  const osmUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encoded}`;
  const osmData = await fetchJsonWithTimeout(osmUrl, 6000);
  const first = Array.isArray(osmData) ? osmData[0] : null;
  if (first?.lat && first?.lon) {
    return {
      matchedAddress: first.display_name || address,
      lat: Number(first.lat),
      lon: Number(first.lon),
      geoid: null,
      tractName: null,
      countyName: null,
      stateFips: null,
      source: 'OpenStreetMap Nominatim',
    };
  }

  return null;
}

async function queryArcGisPoint(layerUrl, lon, lat, outFields = '*') {
  const geom = encodeURIComponent(`${lon},${lat}`);
  const url = `${layerUrl}/query?geometry=${geom}&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=${encodeURIComponent(outFields)}&returnGeometry=false&f=json`;
  const data = await fetchJsonWithTimeout(url, 6500);
  return Array.isArray(data?.features) ? data.features : null;
}

async function lookupParcelEntitlements(address) {
  const cleanAddress = String(address || '').trim();
  if (!cleanAddress) {
    throw new Error('Address is required for parcel lookup.');
  }

  const geo = await geocodeAddress(cleanAddress);
  if (!geo) {
    return {
      found: false,
      query: cleanAddress,
      error: 'Could not geocode address. Try including street number, city, and state (e.g., "1200 N Bruce St, Las Vegas, NV").',
    };
  }

  const { lat, lon } = geo;

  // Query all 4 public government GIS layers in parallel
  const [qctFeatures, ddaFeatures, femaFeatures, ozFeatures] = await Promise.all([
    queryArcGisPoint(
      'https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/Qualified_Census_Tracts/FeatureServer/0',
      lon,
      lat
    ),
    queryArcGisPoint(
      'https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/Difficult_Development_Areas/FeatureServer/0',
      lon,
      lat
    ),
    queryArcGisPoint(
      'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28',
      lon,
      lat,
      'FLD_ZONE,ZONE_SUBTY,SFHA_TF'
    ),
    queryArcGisPoint(
      'https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/Opportunity_Zones/FeatureServer/13',
      lon,
      lat
    ),
  ]);

  const inQct = Array.isArray(qctFeatures) ? qctFeatures.length > 0 : null;
  const inDda = Array.isArray(ddaFeatures) ? ddaFeatures.length > 0 : null;
  const boostEligible130 = Boolean(inQct || inDda);

  const femaAttr = femaFeatures?.[0]?.attributes || null;
  const floodZone = femaAttr?.FLD_ZONE || (femaFeatures !== null ? 'Zone X (Unshaded)' : 'Unavailable');
  const isSpecialFloodHazard = femaAttr?.SFHA_TF === 'T';

  const inOpportunityZone = Array.isArray(ozFeatures) ? ozFeatures.length > 0 : null;

  return {
    found: true,
    query: cleanAddress,
    matchedAddress: geo.matchedAddress,
    coordinates: { lat, lon },
    census: {
      geoid: geo.geoid,
      tractName: geo.tractName,
      countyName: geo.countyName,
      geocoder: geo.source,
    },
    entitlements: {
      qct: {
        eligible: inQct,
        label: inQct === true ? 'YES — Qualified Census Tract' : inQct === false ? 'No' : 'Service Timeout',
      },
      dda: {
        eligible: inDda,
        label: inDda === true ? 'YES — Difficult Development Area' : inDda === false ? 'No' : 'Service Timeout',
      },
      basisBoost130: {
        eligible: boostEligible130,
        label: boostEligible130 ? 'ELIGIBLE (130% LIHTC Basis Boost)' : 'Standard 100% Basis',
      },
      flood: {
        zone: floodZone,
        sfha: isSpecialFloodHazard,
        subType: femaAttr?.ZONE_SUBTY || null,
        label: isSpecialFloodHazard ? `${floodZone} — High-Risk Floodplain (Requires Insurance/LOMA)` : `${floodZone} — Minimal Flood Hazard`,
      },
      opportunityZone: {
        eligible: inOpportunityZone,
        label: inOpportunityZone === true ? 'YES — Federal Opportunity Zone' : inOpportunityZone === false ? 'No' : 'Service Timeout',
      },
    },
    mapEmbedUrl: `https://www.openstreetmap.org/export/embed.html?bbox=${(lon - 0.008).toFixed(5)},${(lat - 0.006).toFixed(5)},${(lon + 0.008).toFixed(5)},${(lat + 0.006).toFixed(5)}&layer=mapnik&marker=${lat.toFixed(5)},${lon.toFixed(5)}`,
    checkedAt: new Date().toISOString(),
  };
}

module.exports = { lookupParcelEntitlements };
