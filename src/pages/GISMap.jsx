
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  MapContainer,
  TileLayer,
  ZoomControl,
  ScaleControl,
  CircleMarker,
  Polyline,
  Polygon,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import {
  Layers,
  Search,
  Maximize,
  Minimize,
  LocateFixed,
  Home,
  RotateCcw,
  Ruler,
  Square,
  X,
  MapPin,
  Check,
  Loader2,
} from 'lucide-react'
import 'leaflet/dist/leaflet.css'

const DEFAULT_CENTER = [31.27, 72.33]
const DEFAULT_ZOOM = 11

const GIS_TILES_BASE_URL =
  'https://pswzlmspgrffbfddbkzs.supabase.co/storage/v1/object/public/gis-public-tiles'

/*
 * Public GIS configuration is intentionally static.
 * No Supabase layer IDs, feature IDs, vector geometries,
 * GeoJSON or GIS attributes are requested by this page.
 */
const GIS_LAYERS = [
  {
    key: 'town',
    name: 'Town Boundary',
    folder: 'town',
    description: 'Town boundary raster',
    defaultVisible: true,
  },
  {
    key: 'subdivision',
    name: 'Subdivision Boundaries',
    folder: 'subdivision',
    description: 'Subdivision boundary raster',
    defaultVisible: true,
  },
  {
    key: 'jurisdiction',
    name: 'WASA Jurisdiction',
    folder: 'jurisdiction',
    description: 'WASA jurisdiction raster',
    defaultVisible: true,
  },
  {
    key: 'disposal',
    name: 'Disposal Stations',
    folder: 'disposal',
    description: 'Disposal station raster',
    defaultVisible: true,
  },
]

const BASEMAPS = [
  {
    id: 'standard',
    name: 'OpenStreetMap',
    description: 'Standard street map',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    subdomains: 'abc',
  },
  {
    id: 'light',
    name: 'CartoDB Light',
    description: 'Clean light map',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    subdomains: 'abcd',
  },
  {
    id: 'satellite',
    name: 'Esri Satellite',
    description: 'Satellite imagery',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
  },
]

function MapBridge({ onReady, onMove, onMapClick, measureMode }) {
  const map = useMap()

  useEffect(() => {
    onReady(map)
  }, [map, onReady])

  useMapEvents({
    mousemove(event) {
      onMove(event.latlng)
    },
    click(event) {
      if (measureMode) {
        onMapClick(event.latlng)
      }
    },
  })

  return null
}

function formatDistance(meters) {
  if (meters < 1000) return `${meters.toFixed(1)} m`
  return `${(meters / 1000).toFixed(2)} km`
}

function calculateArea(points) {
  if (points.length < 3) return 0

  const radius = 6378137
  let total = 0

  for (let i = 0; i < points.length; i += 1) {
    const current = points[i]
    const next = points[(i + 1) % points.length]

    total +=
      ((next.lng - current.lng) * Math.PI / 180) *
      (
        2 +
        Math.sin(current.lat * Math.PI / 180) +
        Math.sin(next.lat * Math.PI / 180)
      )
  }

  return Math.abs((total * radius * radius) / 2)
}

function MapTools({
  map,
  onDefaultView,
  onLocate,
  onToggleFullscreen,
  isFullscreen,
  measureMode,
  setMeasureMode,
  clearMeasurement,
}) {
  const buttonClass =
    'flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 hover:text-[#075985]'

  return (
    <div className="absolute left-3 top-3 z-[500] flex flex-col gap-2">
      <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-md">
        <button
          type="button"
          className={buttonClass}
          title="Zoom in"
          onClick={() => map?.zoomIn()}
        >
          <span className="text-xl leading-none">+</span>
        </button>

        <div className="h-px bg-slate-200" />

        <button
          type="button"
          className={buttonClass}
          title="Zoom out"
          onClick={() => map?.zoomOut()}
        >
          <span className="text-xl leading-none">−</span>
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          className={buttonClass}
          title="Default map view"
          onClick={onDefaultView}
        >
          <Home size={17} />
        </button>

        <button
          type="button"
          className={buttonClass}
          title="My location"
          onClick={onLocate}
        >
          <LocateFixed size={17} />
        </button>

        <button
          type="button"
          className={buttonClass}
          title={isFullscreen ? 'Exit full screen' : 'Full screen'}
          onClick={onToggleFullscreen}
        >
          {isFullscreen ? <Minimize size={17} /> : <Maximize size={17} />}
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          className={`${buttonClass} ${
            measureMode === 'distance'
              ? 'border-[#075985] bg-blue-50 text-[#075985]'
              : ''
          }`}
          title="Measure distance"
          onClick={() =>
            setMeasureMode(measureMode === 'distance' ? null : 'distance')
          }
        >
          <Ruler size={17} />
        </button>

        <button
          type="button"
          className={`${buttonClass} ${
            measureMode === 'area'
              ? 'border-[#075985] bg-blue-50 text-[#075985]'
              : ''
          }`}
          title="Measure area"
          onClick={() =>
            setMeasureMode(measureMode === 'area' ? null : 'area')
          }
        >
          <Square size={16} />
        </button>

        {measureMode && (
          <button
            type="button"
            className={buttonClass}
            title="Clear measurement"
            onClick={clearMeasurement}
          >
            <RotateCcw size={16} />
          </button>
        )}
      </div>
    </div>
  )
}

export default function GISMap() {
  const [visibleLayers, setVisibleLayers] = useState(() =>
    Object.fromEntries(
      GIS_LAYERS.map(layer => [layer.key, layer.defaultVisible])
    )
  )

  const [panelOpen, setPanelOpen] = useState(false)
  const [activeBasemap, setActiveBasemap] = useState('standard')

  const [searchText, setSearchText] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')

  const [measureMode, setMeasureMode] = useState(null)
  const [measurementPoints, setMeasurementPoints] = useState([])

  const [cursorPosition, setCursorPosition] = useState(null)
  const [map, setMap] = useState(null)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const mapWrapperRef = useRef(null)

  const activeLayers = useMemo(
    () => GIS_LAYERS.filter(layer => visibleLayers[layer.key]),
    [visibleLayers]
  )

  const currentBasemap =
    BASEMAPS.find(item => item.id === activeBasemap) || BASEMAPS[0]

  const handleMapReady = useCallback(instance => {
    setMap(instance)
  }, [])

  const handleMapMove = useCallback(latlng => {
    setCursorPosition(latlng)
  }, [])

  const handleMapClick = useCallback(latlng => {
    setMeasurementPoints(previous => [...previous, latlng])
  }, [])

  const toggleLayer = key => {
    setVisibleLayers(previous => ({
      ...previous,
      [key]: !previous[key],
    }))
  }

  const goToDefaultView = () => {
    map?.setView(DEFAULT_CENTER, DEFAULT_ZOOM)
  }

  const locateMe = () => {
    if (!navigator.geolocation) {
      window.alert('Your browser does not support location services.')
      return
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        map?.setView([coords.latitude, coords.longitude], 16)
      },
      () => {
        window.alert(
          'Location access was not available. Please allow location permission in your browser.'
        )
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
      }
    )
  }

  const toggleFullscreen = async () => {
    const element = mapWrapperRef.current

    if (!element) return

    try {
      if (!document.fullscreenElement) {
        await element.requestFullscreen()
      } else {
        await document.exitFullscreen()
      }
    } catch {
      window.alert('Full screen is not available in this browser.')
    }
  }

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))

      window.setTimeout(() => {
        map?.invalidateSize()
      }, 100)
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
    }
  }, [map])

  const searchLocation = async event => {
    event.preventDefault()

    const query = searchText.trim()

    if (!query) return

    setSearching(true)
    setSearchError('')

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`
      )

      if (!response.ok) {
        throw new Error('Search service is unavailable.')
      }

      const results = await response.json()

      if (!results.length) {
        throw new Error('No matching location found.')
      }

      const result = results[0]

      map?.setView(
        [Number(result.lat), Number(result.lon)],
        15
      )
    } catch (error) {
      setSearchError(error.message || 'Unable to search this location.')
    } finally {
      setSearching(false)
    }
  }

  const clearMeasurement = () => {
    setMeasurementPoints([])
  }

  const changeMeasureMode = mode => {
    setMeasureMode(mode)
    setMeasurementPoints([])
  }

  const distanceMeters = measurementPoints.reduce(
    (total, point, index) => {
      if (index === 0) return total

      return total + measurementPoints[index - 1].distanceTo(point)
    },
    0
  )

  const areaSquareMeters = calculateArea(measurementPoints)

  const measurementLabel =
    measureMode === 'distance'
      ? formatDistance(distanceMeters)
      : areaSquareMeters >= 1000000
        ? `${(areaSquareMeters / 1000000).toFixed(3)} km²`
        : `${areaSquareMeters.toFixed(1)} m²`

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-700">
              Water and Sanitation Agency, Jhang
            </p>

            <h1 className="mt-0.5 text-xl font-bold text-[#061D33] sm:text-2xl">
              GIS Mapping System
            </h1>
          </div>

          <Link
            to="/admin-login"
            className="shrink-0 rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-[#073B5C] transition hover:border-[#075985] hover:bg-slate-50"
          >
            Admin Login
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-[1600px] px-3 py-3 sm:px-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-800">
              Interactive GIS Map
            </h2>

            <p className="text-xs text-slate-500">
              {activeLayers.length} of {GIS_LAYERS.length} raster layers visible
              {measureMode
                ? ` · ${
                    measureMode === 'distance'
                      ? 'Distance measurement active'
                      : 'Area measurement active'
                  }`
                : ''}
            </p>
          </div>

          <form
            onSubmit={searchLocation}
            className="flex w-full max-w-md gap-2"
          >
            <div className="relative min-w-0 flex-1">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={16}
              />

              <input
                value={searchText}
                onChange={event => setSearchText(event.target.value)}
                placeholder="Search a place or address..."
                className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition focus:border-[#075985] focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <button
              type="submit"
              disabled={searching}
              className="flex h-10 items-center gap-2 rounded-lg bg-[#073B5C] px-4 text-sm font-semibold text-white hover:bg-[#075985] disabled:opacity-60"
            >
              {searching ? (
                <Loader2 className="animate-spin" size={15} />
              ) : (
                <Search size={15} />
              )}

              <span className="hidden sm:inline">Search</span>
            </button>
          </form>
        </div>

        {searchError && (
          <p className="mb-2 text-xs text-red-600" role="alert">
            {searchError}
          </p>
        )}

        <div
          ref={mapWrapperRef}
          className="relative isolate h-[calc(100vh-190px)] min-h-[560px] overflow-hidden rounded-xl border border-slate-300 bg-slate-100 shadow-sm"
        >
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={DEFAULT_ZOOM}
            minZoom={10}
            maxZoom={19}
            scrollWheelZoom
            zoomControl={false}
            className="h-full w-full"
          >
            <TileLayer
              key={currentBasemap.id}
              attribution={currentBasemap.attribution}
              url={currentBasemap.url}
              subdomains={currentBasemap.subdomains || 'abc'}
              maxZoom={19}
            />

            <ZoomControl position="bottomright" />
            <ScaleControl position="bottomleft" imperial={false} />

            <MapBridge
              onReady={handleMapReady}
              onMove={handleMapMove}
              onMapClick={handleMapClick}
              measureMode={measureMode}
            />

            {/* Raster PNG tiles only. No public vector overlays. */}
            {activeLayers.map((layer, index) => (
              <TileLayer
                key={layer.key}
                url={`${GIS_TILES_BASE_URL}/${layer.folder}/{z}/{x}/{y}.png`}
                minZoom={10}
                maxNativeZoom={17}
                maxZoom={19}
                opacity={1}
                zIndex={10 + index}
              />
            ))}

            {/* Measurement visualization is temporary client-side only. */}
            {measurementPoints.length > 0 && (
              <>
                <Polyline
                  positions={measurementPoints}
                  pathOptions={{
                    color: '#e11d48',
                    weight: 3,
                    dashArray: '7 6',
                  }}
                />

                {measureMode === 'area' && measurementPoints.length >= 3 && (
                  <Polygon
                    positions={measurementPoints}
                    pathOptions={{
                      color: '#e11d48',
                      weight: 2,
                      fillColor: '#fb7185',
                      fillOpacity: 0.16,
                    }}
                  />
                )}

                {measurementPoints.map((point, index) => (
                  <CircleMarker
                    key={`${point.lat}-${point.lng}-${index}`}
                    center={point}
                    radius={4}
                    pathOptions={{
                      color: '#9f1239',
                      fillColor: '#fff',
                      fillOpacity: 1,
                      weight: 2,
                    }}
                  />
                ))}
              </>
            )}
          </MapContainer>

          <MapTools
            map={map}
            onDefaultView={goToDefaultView}
            onLocate={locateMe}
            onToggleFullscreen={toggleFullscreen}
            isFullscreen={isFullscreen}
            measureMode={measureMode}
            setMeasureMode={changeMeasureMode}
            clearMeasurement={clearMeasurement}
          />

          <button
            type="button"
            onClick={() => setPanelOpen(open => !open)}
            className="absolute right-3 top-3 z-[600] flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-md transition hover:bg-slate-50"
            aria-expanded={panelOpen}
          >
            <Layers size={17} />
            <span>Layers</span>
          </button>

          {panelOpen && (
            <aside className="absolute bottom-3 right-3 top-16 z-[550] w-[min(340px,calc(100%-24px))] overflow-y-auto rounded-xl border border-slate-200 bg-white/95 p-3 shadow-xl backdrop-blur-sm">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#061D33]">
                  Map Layers
                </h3>

                <button
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
                  aria-label="Close controls"
                >
                  <X size={17} />
                </button>
              </div>

              <section className="rounded-lg border border-slate-200 bg-white p-3">
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                  Raster Layers
                </h4>

                <div className="space-y-3">
                  {GIS_LAYERS.map(layer => (
                    <label
                      key={layer.key}
                      className="flex cursor-pointer items-start gap-2.5 text-[13px] text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(visibleLayers[layer.key])}
                        onChange={() => toggleLayer(layer.key)}
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-pointer accent-[#075985]"
                      />

                      <span>
                        <span className="block font-medium">
                          {layer.name}
                        </span>

                        <span className="mt-0.5 block text-[10px] text-slate-400">
                          {layer.description}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </section>

              <section className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                  Map Legend
                </h4>

                <div className="space-y-2 text-xs text-slate-700">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-5 rounded-sm border border-slate-400 bg-slate-200" />
                    <span>Raster GIS layer</span>
                  </div>

                  <p className="pt-1 text-[10px] leading-4 text-slate-400">
                    GIS information is displayed as raster map tiles.
                  </p>
                </div>
              </section>

              <section className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
                <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                  Basemap
                </h4>

                <div className="space-y-1">
                  {BASEMAPS.map(basemap => (
                    <button
                      type="button"
                      key={basemap.id}
                      onClick={() => setActiveBasemap(basemap.id)}
                      className={`flex w-full items-start gap-2 rounded-md px-2 py-2 text-left transition ${
                        activeBasemap === basemap.id
                          ? 'bg-blue-50 text-[#073B5C]'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          activeBasemap === basemap.id
                            ? 'border-[#075985] bg-[#075985] text-white'
                            : 'border-slate-300'
                        }`}
                      >
                        {activeBasemap === basemap.id && <Check size={10} />}
                      </span>

                      <span className="min-w-0">
                        <span className="block text-xs font-semibold">
                          {basemap.name}
                        </span>

                        <span className="mt-0.5 block text-[10px] leading-4 text-slate-500">
                          {basemap.description}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </aside>
          )}

          {measureMode && (
            <div className="absolute bottom-12 left-3 z-[520] max-w-[calc(100%-24px)] rounded-lg border border-rose-200 bg-white/95 px-3 py-2 text-xs text-slate-700 shadow-md">
              <div className="font-semibold text-rose-700">
                {measureMode === 'distance'
                  ? 'Distance measurement'
                  : 'Area measurement'}
              </div>

              <div className="mt-0.5">
                {measurementPoints.length} points · {measurementLabel}
              </div>

              <div className="mt-0.5 text-[10px] text-slate-500">
                Click on the map to add points. Select the active tool again to stop.
              </div>
            </div>
          )}

          {cursorPosition && (
            <div className="absolute bottom-2 left-1/2 z-[450] hidden -translate-x-1/2 rounded-md bg-white/90 px-2 py-1 text-[10px] tabular-nums text-slate-600 shadow sm:block">
              {cursorPosition.lat.toFixed(5)}, {cursorPosition.lng.toFixed(5)}
            </div>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
          <span className="flex items-center gap-1">
            <MapPin size={11} />
            WASA Jhang GIS view
          </span>

          <span>Basemap credits are displayed on the map.</span>
        </div>
      </section>
    </main>
  )
}
