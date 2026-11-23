
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { MapContainer, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import '@geoman-io/leaflet-geoman-free'
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css'
import 'leaflet/dist/leaflet.css'
import { supabase } from '../lib/supabase'

const BASEMAPS = {
  OpenStreetMap: {
    name: 'OpenStreetMap',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  CartoDB: {
    name: 'CartoDB Light',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
  },
  Esri: {
    name: 'Esri Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
  },
}

const DEFAULT_SETTINGS = {
  default_basemap: 'OpenStreetMap',
  default_center: [31.269, 72.316],
  default_zoom: 12,
  controls: {
    search: true,
    locate: true,
    fullscreen: true,
    measurement: true,
    export: true,
  },
}

const DEFAULT_STYLE = {
  pointColor: '#2563eb',
  pointSize: 7,
  pointOpacity: 1,

  lineColor: '#075985',
  lineWidth: 3,
  lineOpacity: 1,

  polygonFillColor: '#0ea5e9',
  polygonFillOpacity: 0.2,
  polygonBorderColor: '#1d4ed8',
  polygonBorderWidth: 2,
  polygonBorderOpacity: 1,

  layerOpacity: 1,
}

const CATEGORIES = [
  'Sewerage Network',
  'Disposal Stations',
  'WASA Jurisdiction',
  'Manholes',
  'Pipelines',
  'Other',
]

// Supports both new and previously saved styling keys.
const normalizeStyleConfig = saved => ({
  ...DEFAULT_STYLE,
  ...(saved || {}),

  pointColor:
    saved?.pointColor ||
    saved?.color ||
    DEFAULT_STYLE.pointColor,

  pointSize: Number(saved?.pointSize ?? 7),
  pointOpacity: Number(saved?.pointOpacity ?? 1),

  lineColor:
    saved?.lineColor ||
    saved?.color ||
    DEFAULT_STYLE.lineColor,

  lineWidth: Number(saved?.lineWidth ?? saved?.weight ?? 3),
  lineOpacity: Number(saved?.lineOpacity ?? saved?.opacity ?? 1),

  polygonFillColor:
    saved?.polygonFillColor ||
    saved?.fillColor ||
    DEFAULT_STYLE.polygonFillColor,

  polygonFillOpacity: Number(
    saved?.polygonFillOpacity ??
    saved?.fillOpacity ??
    0.2
  ),

  polygonBorderColor:
    saved?.polygonBorderColor ||
    saved?.color ||
    DEFAULT_STYLE.polygonBorderColor,

  polygonBorderWidth: Number(
    saved?.polygonBorderWidth ??
    saved?.weight ??
    2
  ),

  polygonBorderOpacity: Number(
    saved?.polygonBorderOpacity ??
    saved?.opacity ??
    1
  ),

  layerOpacity: Number(saved?.layerOpacity ?? 1),
})

const getFeatureStyle = (geometryType, style) => {
  const layerOpacity = Number(style.layerOpacity)

  if (
    geometryType === 'Polygon' ||
    geometryType === 'MultiPolygon'
  ) {
    return {
      color: style.polygonBorderColor,
      weight: Number(style.polygonBorderWidth),
      opacity:
        Number(style.polygonBorderOpacity) * layerOpacity,
      fillColor: style.polygonFillColor,
      fillOpacity:
        Number(style.polygonFillOpacity) * layerOpacity,
    }
  }

  return {
    color: style.lineColor,
    weight: Number(style.lineWidth),
    opacity: Number(style.lineOpacity) * layerOpacity,
    fillOpacity: 0,
  }
}

function MapEditorTools({
  features,
  styleConfig,
  onSelectFeature,
  onCreated,
  onRemoved,
  onMapReady,
  onGroupReady,
}) {
  const map = useMap()
  const groupRef = useRef(null)

  useEffect(() => {
    const group = L.featureGroup().addTo(map)

    groupRef.current = group
    onGroupReady(group)
    onMapReady(map)

    if (map.pm) {
      map.pm.addControls({
        position: 'topleft',
        drawMarker: true,
        drawPolyline: true,
        drawPolygon: true,
        drawRectangle: false,
        drawCircle: false,
        drawCircleMarker: false,
        drawText: false,
        editMode: true,
        dragMode: false,
        cutPolygon: false,
        removalMode: true,
        rotateMode: false,
      })

      map.pm.setGlobalOptions({
        snappable: true,
        continueDrawing: false,
        pathOptions: {
          color: styleConfig.lineColor,
          fillColor: styleConfig.polygonFillColor,
          weight: Number(styleConfig.lineWidth),
          opacity:
            Number(styleConfig.lineOpacity) *
            Number(styleConfig.layerOpacity),
          fillOpacity:
            Number(styleConfig.polygonFillOpacity) *
            Number(styleConfig.layerOpacity),
        },
      })
    }

    const handleCreate = event => {
      const layer = event.layer

      layer._gisFeatureId = null
      layer._gisProperties = {}

      group.addLayer(layer)

      if (layer.setStyle) {
        layer.setStyle(getFeatureStyle(
          layer instanceof L.Polygon ? 'Polygon' : 'LineString',
          styleConfig
        ))
      }

      layer.on('click', () => {
        onSelectFeature({
          id: null,
          properties: layer._gisProperties || {},
          layer,
        })
      })

      onCreated()

      onSelectFeature({
        id: null,
        properties: {},
        layer,
      })
    }

    const handleRemove = event => {
      const layer = event.layer

      if (layer?._gisFeatureId) {
        onRemoved(layer._gisFeatureId)
      }

      onSelectFeature(null)
    }

    map.on('pm:create', handleCreate)
    map.on('pm:remove', handleRemove)

    return () => {
      map.off('pm:create', handleCreate)
      map.off('pm:remove', handleRemove)

      if (map.pm) {
        map.pm.removeControls()
      }

      map.removeLayer(group)

      groupRef.current = null
      onGroupReady(null)
      onMapReady(null)
    }
  }, [
    map,
    onGroupReady,
    onMapReady,
    onSelectFeature,
    onCreated,
    onRemoved,
  ])

  // Display and refresh features whenever styling changes.
  useEffect(() => {
    const group = groupRef.current
    if (!group) return

    group.clearLayers()

    features.forEach(feature => {
      if (!feature.geometry) return

      try {
        const geoLayer = L.geoJSON(
          {
            type: 'Feature',
            geometry: feature.geometry,
            properties: feature.properties || {},
          },
          {
            style: geoFeature =>
              getFeatureStyle(
                geoFeature.geometry?.type,
                styleConfig
              ),

            pointToLayer: (_geoFeature, latlng) => {
              const opacity =
                Number(styleConfig.pointOpacity) *
                Number(styleConfig.layerOpacity)

              return L.circleMarker(latlng, {
                radius: Number(styleConfig.pointSize),
                color: styleConfig.pointColor,
                fillColor: styleConfig.pointColor,
                weight: 2,
                opacity,
                fillOpacity: opacity,
              })
            },
          }
        )

        geoLayer.eachLayer(layer => {
          layer._gisFeatureId = feature.id
          layer._gisProperties = feature.properties || {}

          layer.on('click', () => {
            onSelectFeature({
              id: feature.id,
              properties: layer._gisProperties,
              layer,
            })
          })

          group.addLayer(layer)
        })
      } catch (error) {
        console.error('Unable to display GIS feature:', error)
      }
    })

    if (map.pm) {
      map.pm.setGlobalOptions({
        pathOptions: {
          color: styleConfig.lineColor,
          fillColor: styleConfig.polygonFillColor,
          weight: Number(styleConfig.lineWidth),
          opacity:
            Number(styleConfig.lineOpacity) *
            Number(styleConfig.layerOpacity),
          fillOpacity:
            Number(styleConfig.polygonFillOpacity) *
            Number(styleConfig.layerOpacity),
        },
      })
    }
  }, [features, styleConfig, map, onSelectFeature])

  return null
}

function MapSettingsControl({ settings, setSettings }) {
  const updateControl = (key, value) => {
    setSettings(previous => ({
      ...previous,
      controls: {
        ...previous.controls,
        [key]: value,
      },
    }))
  }

  return (
    <div className="space-y-3">
      <h3 className="font-semibold text-[#061D33]">
        Public Map Controls
      </h3>

      {[
        ['search', 'Search'],
        ['locate', 'Locate Me'],
        ['fullscreen', 'Fullscreen'],
        ['measurement', 'Measurement'],
        ['export', 'Export GeoJSON'],
      ].map(([key, label]) => (
        <label
          key={key}
          className="flex items-center justify-between gap-3 text-sm text-slate-700"
        >
          {label}

          <input
            type="checkbox"
            checked={Boolean(settings.controls?.[key])}
            onChange={event =>
              updateControl(key, event.target.checked)
            }
            className="h-4 w-4 accent-[#075985]"
          />
        </label>
      ))}
    </div>
  )
}

function ColorControl({ label, value, onChange }) {
  return (
    <label className="mb-3 flex items-center justify-between gap-3 text-xs text-slate-600">
      {label}

      <input
        type="color"
        value={value}
        onChange={event => onChange(event.target.value)}
        className="h-8 w-12 cursor-pointer rounded border border-slate-200"
      />
    </label>
  )
}

function RangeControl({
  label,
  value,
  min,
  max,
  step,
  onChange,
  percentage = false,
}) {
  return (
    <label className="mb-3 block text-xs text-slate-600">
      <span className="mb-1 flex justify-between gap-2">
        {label}

        <strong className="text-slate-800">
          {percentage
            ? `${Math.round(Number(value) * 100)}%`
            : value}
        </strong>
      </span>

      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={event => onChange(Number(event.target.value))}
        className="w-full accent-[#075985]"
      />
    </label>
  )
}

export default function ManageGISEditor() {
  const [layers, setLayers] = useState([])
  const [features, setFeatures] = useState([])

  const [selectedLayerId, setSelectedLayerId] = useState('')
  const [selectedFeature, setSelectedFeature] = useState(null)

  const [deletedIds, setDeletedIds] = useState([])

  const [map, setMap] = useState(null)
  const [featureGroup, setFeatureGroup] = useState(null)

  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [layerForm, setLayerForm] = useState(null)
  const [styleConfig, setStyleConfig] = useState(DEFAULT_STYLE)

  const [featureProperties, setFeatureProperties] = useState('{}')
  const [search, setSearch] = useState('')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const selectedLayer = layers.find(
    layer => layer.id === selectedLayerId
  ) || null

  const basemap =
    BASEMAPS[settings.default_basemap] ||
    BASEMAPS.OpenStreetMap

  const filteredLayers = useMemo(() => {
    return layers.filter(layer =>
      `${layer.name} ${layer.category}`
        .toLowerCase()
        .includes(search.toLowerCase())
    )
  }, [layers, search])

  const handleSelectFeature = useCallback(feature => {
    setSelectedFeature(feature)

    setFeatureProperties(
      JSON.stringify(feature?.properties || {}, null, 2)
    )
  }, [])

  const handleMapReady = useCallback(mapInstance => {
    setMap(mapInstance)
  }, [])

  const handleGroupReady = useCallback(group => {
    setFeatureGroup(group)
  }, [])

  const handleFeatureCreated = useCallback(() => {
    setSuccess(
      'New feature drawn. Add its details and save changes.'
    )
    setError('')
  }, [])

  const handleFeatureRemoved = useCallback(id => {
    if (!id) return

    setDeletedIds(previous =>
      previous.includes(id)
        ? previous
        : [...previous, id]
    )
  }, [])

  const loadLayers = async () => {
    const { data, error: loadError } = await supabase
      .from('gis_layers')
      .select('*')
      .order('created_at', { ascending: true })

    if (loadError) throw loadError

    setLayers(data || [])

    if (!selectedLayerId && data?.length) {
      setSelectedLayerId(data[0].id)
    }
  }

  const loadSettings = async () => {
    const { data, error: settingsError } = await supabase
      .from('gis_map_settings')
      .select('settings')
      .eq('id', 1)
      .maybeSingle()

    if (settingsError) throw settingsError

    if (data?.settings) {
      setSettings({
        ...DEFAULT_SETTINGS,
        ...data.settings,
        controls: {
          ...DEFAULT_SETTINGS.controls,
          ...(data.settings.controls || {}),
        },
      })
    }
  }

  const loadFeatures = async layerId => {
    if (!layerId) {
      setFeatures([])
      setDeletedIds([])
      setSelectedFeature(null)
      return
    }

    const { data, error: featureError } = await supabase
      .from('gis_features')
      .select('id, layer_id, feature_order, geometry, properties')
      .eq('layer_id', layerId)
      .order('feature_order', { ascending: true })

    if (featureError) throw featureError

    setFeatures(data || [])
    setDeletedIds([])
    setSelectedFeature(null)
  }

  useEffect(() => {
    let mounted = true

    const initialize = async () => {
      setLoading(true)
      setError('')

      try {
        const [layerResult, settingsResult] = await Promise.all([
          supabase
            .from('gis_layers')
            .select('*')
            .order('created_at', { ascending: true }),

          supabase
            .from('gis_map_settings')
            .select('settings')
            .eq('id', 1)
            .maybeSingle(),
        ])

        if (layerResult.error) throw layerResult.error
        if (settingsResult.error) throw settingsResult.error

        if (!mounted) return

        const loadedLayers = layerResult.data || []

        setLayers(loadedLayers)

        if (loadedLayers.length) {
          setSelectedLayerId(loadedLayers[0].id)
        }

        if (settingsResult.data?.settings) {
          const saved = settingsResult.data.settings

          setSettings({
            ...DEFAULT_SETTINGS,
            ...saved,
            controls: {
              ...DEFAULT_SETTINGS.controls,
              ...(saved.controls || {}),
            },
          })
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || 'Unable to load GIS Editor.')
        }
      } finally {
        if (mounted) setLoading(false)
      }
    }

    initialize()

    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (!selectedLayerId) {
      setFeatures([])
      setDeletedIds([])
      return
    }

    let mounted = true

    const fetchFeatures = async () => {
      try {
        const { data, error: featureError } = await supabase
          .from('gis_features')
          .select('id, layer_id, feature_order, geometry, properties')
          .eq('layer_id', selectedLayerId)
          .order('feature_order', { ascending: true })

        if (featureError) throw featureError

        if (mounted) {
          setFeatures(data || [])
          setDeletedIds([])
          setSelectedFeature(null)
        }
      } catch (err) {
        if (mounted) setError(err.message)
      }
    }

    fetchFeatures()

    return () => {
      mounted = false
    }
  }, [selectedLayerId])

  useEffect(() => {
    if (!selectedLayer) {
      setLayerForm(null)
      return
    }

    setLayerForm({
      name: selectedLayer.name || '',
      category: selectedLayer.category || CATEGORIES[0],
      description: selectedLayer.description || '',
      is_visible: selectedLayer.is_visible,
      is_published: selectedLayer.is_published,
    })

    setStyleConfig(
      normalizeStyleConfig(selectedLayer.style_config)
    )
  }, [selectedLayerId, layers])

  const saveFeatureDetails = () => {
    if (!selectedFeature?.layer) return

    try {
      const parsed = JSON.parse(featureProperties)

      if (
        !parsed ||
        Array.isArray(parsed) ||
        typeof parsed !== 'object'
      ) {
        throw new Error(
          'Feature properties must be a JSON object.'
        )
      }

      selectedFeature.layer._gisProperties = parsed

      setSelectedFeature({
        ...selectedFeature,
        properties: parsed,
      })

      setSuccess(
        'Feature details applied. Click Save All Changes to store them.'
      )
      setError('')
    } catch (err) {
      setError(err.message || 'Invalid feature JSON.')
    }
  }

  const saveAllChanges = async () => {
    if (!selectedLayer || !layerForm || !featureGroup) {
      setError('Select a GIS layer and wait for the map to load.')
      return
    }

    if (!layerForm.name.trim()) {
      setError('Layer name is required.')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      // Save selected layer details and styling.
      const { error: layerError } = await supabase
        .from('gis_layers')
        .update({
          name: layerForm.name.trim(),
          category: layerForm.category,
          description: layerForm.description.trim(),
          is_visible: layerForm.is_visible,
          is_published: layerForm.is_published,
          style_config: styleConfig,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedLayer.id)

      if (layerError) throw layerError

      // Save current map features.
      const drawnLayers = featureGroup.getLayers()

      for (let index = 0; index < drawnLayers.length; index += 1) {
        const layer = drawnLayers[index]
        const geojson = layer.toGeoJSON()
        const geometry = geojson.geometry

        if (!geometry) continue

        const properties = layer._gisProperties || {}

        if (layer._gisFeatureId) {
          const { error: updateError } = await supabase
            .from('gis_features')
            .update({
              geometry,
              properties,
            })
            .eq('id', layer._gisFeatureId)
            .eq('layer_id', selectedLayer.id)

          if (updateError) throw updateError
        } else {
          const { error: insertError } = await supabase
            .from('gis_features')
            .insert({
              layer_id: selectedLayer.id,
              geometry,
              properties,
              feature_order: features.length + index,
            })

          if (insertError) throw insertError
        }
      }

      // Delete features removed from the map.
      if (deletedIds.length) {
        const { error: deleteError } = await supabase
          .from('gis_features')
          .delete()
          .in('id', deletedIds)
          .eq('layer_id', selectedLayer.id)

        if (deleteError) throw deleteError
      }

      // Save global map settings.
      const { error: settingsSaveError } = await supabase
        .from('gis_map_settings')
        .upsert({
          id: 1,
          settings,
          updated_at: new Date().toISOString(),
        })

      if (settingsSaveError) throw settingsSaveError

      // Refresh feature count.
      const { count, error: countError } = await supabase
        .from('gis_features')
        .select('id', {
          count: 'exact',
          head: true,
        })
        .eq('layer_id', selectedLayer.id)

      if (countError) throw countError

      const { error: countUpdateError } = await supabase
        .from('gis_layers')
        .update({
          feature_count: count || 0,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedLayer.id)

      if (countUpdateError) throw countUpdateError

      setSuccess('GIS changes saved successfully.')

      // Reload saved data.
      const { data: refreshedLayers, error: refreshLayerError } =
        await supabase
          .from('gis_layers')
          .select('*')
          .order('created_at', { ascending: true })

      if (refreshLayerError) throw refreshLayerError

      setLayers(refreshedLayers || [])

      const { data: refreshedFeatures, error: refreshFeatureError } =
        await supabase
          .from('gis_features')
          .select('id, layer_id, feature_order, geometry, properties')
          .eq('layer_id', selectedLayer.id)
          .order('feature_order', { ascending: true })

      if (refreshFeatureError) throw refreshFeatureError

      setFeatures(refreshedFeatures || [])
      setDeletedIds([])
      setSelectedFeature(null)
      setFeatureProperties('{}')
    } catch (err) {
      setError(
        err.message ||
        'Unable to save GIS changes. Please check your connection and permissions.'
      )
    } finally {
      setSaving(false)
    }
  }

  const captureDefaultMapView = () => {
    if (!map) {
      setError('Map is not ready yet.')
      return
    }

    const center = map.getCenter()

    setSettings(previous => ({
      ...previous,
      default_center: [center.lat, center.lng],
      default_zoom: map.getZoom(),
    }))

    setSuccess(
      'Current map view captured. Click Save All Changes to store it permanently.'
    )
    setError('')
  }

  const zoomToLayer = () => {
    if (!map || !features.length) return

    const geoJson = L.geoJSON({
      type: 'FeatureCollection',
      features: features.map(feature => ({
        type: 'Feature',
        geometry: feature.geometry,
        properties: feature.properties || {},
      })),
    })

    const bounds = geoJson.getBounds()

    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        padding: [30, 30],
        maxZoom: 16,
      })
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm text-slate-500">
          Loading GIS Editor...
        </p>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-100 p-3 sm:p-5">
      <div className="mx-auto max-w-[1700px]">

        {/* Header */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-500">
              <Link to="/admin" className="hover:text-[#075985]">
                Admin Dashboard
              </Link>
              {' / '}GIS Editor
            </p>

            <h1 className="mt-1 text-2xl font-bold text-[#061D33]">
              GIS Map Editor
            </h1>

            <p className="mt-1 text-sm text-slate-600">
              Manage public map layers, feature details, styling and map settings.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/admin/manage-gis"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              GIS Layer Uploads
            </Link>

            <button
              type="button"
              onClick={captureDefaultMapView}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Set Default View
            </button>

            <button
              type="button"
              onClick={saveAllChanges}
              disabled={saving || !selectedLayer}
              className="rounded-lg bg-[#073B5C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#075985] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save All Changes'}
            </button>
          </div>
        </div>

        {/* Notifications */}
        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {success}
          </div>
        )}

        {/* Main editor */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[250px_minmax(0,1fr)_310px]">

          {/* Left panel */}
          <aside className="space-y-4">

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-bold text-[#061D33]">
                  Map Layers
                </h2>

                <span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600">
                  {layers.length}
                </span>
              </div>

              <input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search layers..."
                className="mb-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#075985]"
              />

              <div className="max-h-[420px] space-y-2 overflow-y-auto">
                {filteredLayers.map(layer => (
                  <button
                    type="button"
                    key={layer.id}
                    onClick={() => setSelectedLayerId(layer.id)}
                    className={`w-full rounded-lg border p-3 text-left transition ${
                      selectedLayerId === layer.id
                        ? 'border-[#075985] bg-blue-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className="block text-sm font-semibold text-[#073B5C]">
                      {layer.name}
                    </span>

                    <span className="mt-1 block text-xs text-slate-500">
                      {layer.category} · {layer.feature_count || 0} features
                    </span>

                    <span className="mt-2 flex flex-wrap gap-1">
                      <span className={`rounded px-2 py-0.5 text-[10px] ${
                        layer.is_visible
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}>
                        {layer.is_visible ? 'Visible' : 'Hidden'}
                      </span>

                      <span className={`rounded px-2 py-0.5 text-[10px] ${
                        layer.is_published
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}>
                        {layer.is_published ? 'Published' : 'Draft'}
                      </span>
                    </span>
                  </button>
                ))}

                {!filteredLayers.length && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    No GIS layers found.
                  </p>
                )}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-bold text-[#061D33]">
                Map Settings
              </h2>

              <label className="mb-2 block text-xs font-medium text-slate-600">
                Default Basemap
              </label>

              <select
                value={settings.default_basemap}
                onChange={event =>
                  setSettings(previous => ({
                    ...previous,
                    default_basemap: event.target.value,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {Object.keys(BASEMAPS).map(key => (
                  <option key={key} value={key}>
                    {BASEMAPS[key].name}
                  </option>
                ))}
              </select>

              <div className="mt-4">
                <MapSettingsControl
                  settings={settings}
                  setSettings={setSettings}
                />
              </div>
            </section>
          </aside>

          {/* Map */}
          <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div>
                <p className="text-sm font-bold text-[#061D33]">
                  {selectedLayer?.name || 'Select a GIS layer'}
                </p>

                <p className="text-xs text-slate-500">
                  Draw using the map tools. Select a feature to edit its details.
                </p>
              </div>

              <button
                type="button"
                onClick={zoomToLayer}
                disabled={!features.length}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-[#075985] disabled:opacity-40"
              >
                Zoom to Layer
              </button>
            </div>

            <div className="h-[650px] min-h-[480px]">
              <MapContainer
                center={
                  settings.default_center ||
                  DEFAULT_SETTINGS.default_center
                }
                zoom={settings.default_zoom || 12}
                scrollWheelZoom
                className="h-full w-full"
              >
                <TileLayer
                  key={settings.default_basemap}
                  url={basemap.url}
                  attribution={basemap.attribution}
                />

                <MapEditorTools
                  features={features}
                  styleConfig={styleConfig}
                  onSelectFeature={handleSelectFeature}
                  onCreated={handleFeatureCreated}
                  onRemoved={handleFeatureRemoved}
                  onMapReady={handleMapReady}
                  onGroupReady={handleGroupReady}
                />
              </MapContainer>
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500">
              Drawing tools are available on the map's left side. Changes are not permanent until saved.
            </div>
          </section>

          {/* Right panel */}
          <aside className="space-y-4">

            {/* Layer details */}
            {selectedLayer && layerForm && (
              <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="mb-3 font-bold text-[#061D33]">
                  Layer Details
                </h2>

                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Layer Name
                </label>

                <input
                  value={layerForm.name}
                  onChange={event =>
                    setLayerForm(previous => ({
                      ...previous,
                      name: event.target.value,
                    }))
                  }
                  className="mb-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Category
                </label>

                <select
                  value={layerForm.category}
                  onChange={event =>
                    setLayerForm(previous => ({
                      ...previous,
                      category: event.target.value,
                    }))
                  }
                  className="mb-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {CATEGORIES.map(category => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>

                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Description
                </label>

                <textarea
                  rows={3}
                  value={layerForm.description}
                  onChange={event =>
                    setLayerForm(previous => ({
                      ...previous,
                      description: event.target.value,
                    }))
                  }
                  className="mb-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />

                <label className="mb-3 flex items-center justify-between text-sm text-slate-700">
                  Visible on public map

                  <input
                    type="checkbox"
                    checked={Boolean(layerForm.is_visible)}
                    onChange={event =>
                      setLayerForm(previous => ({
                        ...previous,
                        is_visible: event.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#075985]"
                  />
                </label>

                <label className="flex items-center justify-between text-sm text-slate-700">
                  Published

                  <input
                    type="checkbox"
                    checked={Boolean(layerForm.is_published)}
                    onChange={event =>
                      setLayerForm(previous => ({
                        ...previous,
                        is_published: event.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#075985]"
                  />
                </label>
              </section>
            )}

            {/* Layer Styling */}
            {selectedLayer && (
              <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h2 className="font-bold text-[#061D33]">
                    Layer Styling
                  </h2>

                  <button
                    type="button"
                    onClick={() =>
                      setStyleConfig({ ...DEFAULT_STYLE })
                    }
                    className="text-xs font-medium text-red-600 hover:text-red-700"
                  >
                    Reset Styling
                  </button>
                </div>

                {/* Point Styling */}
                <div className="mb-5 border-b border-slate-100 pb-4">
                  <h3 className="mb-3 text-sm font-semibold text-[#075985]">
                    Point Styling
                  </h3>

                  <ColorControl
                    label="Point Color"
                    value={styleConfig.pointColor}
                    onChange={value =>
                      setStyleConfig(p => ({
                        ...p,
                        pointColor: value,
                      }))
                    }
                  />

                  <RangeControl
                    label="Point Size"
                    value={styleConfig.pointSize}
                    min={3}
                    max={18}
                    step={1}
                    onChange={value =>
                      setStyleConfig(p => ({
                        ...p,
                        pointSize: value,
                      }))
                    }
                  />

                  <RangeControl
                    label="Point Opacity"
                    value={styleConfig.pointOpacity}
                    min={0}
                    max={1}
                    step={0.05}
                    percentage
                    onChange={value =>
                      setStyleConfig(p => ({
                        ...p,
                        pointOpacity: value,
                      }))
                    }
                  />
                </div>

                {/* Line Styling */}
                <div className="mb-5 border-b border-slate-100 pb-4">
                  <h3 className="mb-3 text-sm font-semibold text-[#075985]">
                    Line Styling
                  </h3>

                  <ColorControl
                    label="Line Color"
                    value={styleConfig.lineColor}
                    onChange={value =>
                      setStyleConfig(p => ({
                        ...p,
                        lineColor: value,
                      }))
                    }
                  />

                  <RangeControl
                    label="Line Width"
                    value={styleConfig.lineWidth}
                    min={1}
                    max={12}
                    step={1}
                    onChange={value =>
                      setStyleConfig(p => ({
                        ...p,
                        lineWidth: value,
                      }))
                    }
                  />

                  <RangeControl
                    label="Line Opacity"
                    value={styleConfig.lineOpacity}
                    min={0}
                    max={1}
                    step={0.05}
                    percentage
                    onChange={value =>
                      setStyleConfig(p => ({
                        ...p,
                        lineOpacity: value,
                      }))
                    }
                  />
                </div>

                {/* Polygon Styling */}
                <div className="mb-5 border-b border-slate-100 pb-4">
                  <h3 className="mb-3 text-sm font-semibold text-[#075985]">
                    Polygon Styling
                  </h3>

                  <ColorControl
                    label="Fill Color"
                    value={styleConfig.polygonFillColor}
                    onChange={value =>
                      setStyleConfig(p => ({
                        ...p,
                        polygonFillColor: value,
                      }))
                    }
                  />

                  <ColorControl
                    label="Border Color"
                    value={styleConfig.polygonBorderColor}
                    onChange={value =>
                      setStyleConfig(p => ({
                        ...p,
                        polygonBorderColor: value,
                      }))
                    }
                  />

                  <RangeControl
                    label="Fill Transparency"
                    value={styleConfig.polygonFillOpacity}
                    min={0}
                    max={1}
                    step={0.05}
                    percentage
                    onChange={value =>
                      setStyleConfig(p => ({
                        ...p,
                        polygonFillOpacity: value,
                      }))
                    }
                  />

                  <RangeControl
                    label="Border Width"
                    value={styleConfig.polygonBorderWidth}
                    min={1}
                    max={10}
                    step={1}
                    onChange={value =>
                      setStyleConfig(p => ({
                        ...p,
                        polygonBorderWidth: value,
                      }))
                    }
                  />

                  <RangeControl
                    label="Border Opacity"
                    value={styleConfig.polygonBorderOpacity}
                    min={0}
                    max={1}
                    step={0.05}
                    percentage
                    onChange={value =>
                      setStyleConfig(p => ({
                        ...p,
                        polygonBorderOpacity: value,
                      }))
                    }
                  />
                </div>

                {/* Overall Layer Opacity */}
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-[#075985]">
                    Overall Layer Transparency
                  </h3>

                  <RangeControl
                    label="Layer Opacity"
                    value={styleConfig.layerOpacity}
                    min={0}
                    max={1}
                    step={0.05}
                    percentage
                    onChange={value =>
                      setStyleConfig(p => ({
                        ...p,
                        layerOpacity: value,
                      }))
                    }
                  />
                </div>

                <p className="mt-4 rounded-lg bg-blue-50 p-3 text-[11px] leading-5 text-blue-800">
                  Styling changes are previewed on the map. Click
                  Save All Changes to save them permanently.
                </p>
              </section>
            )}

            {/* Feature details */}
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-bold text-[#061D33]">
                Feature Details
              </h2>

              {selectedFeature ? (
                <>
                  <p className="mb-2 text-xs text-slate-500">
                    {selectedFeature.id
                      ? 'Existing feature'
                      : 'New feature'}
                  </p>

                  <textarea
                    rows={10}
                    value={featureProperties}
                    onChange={event =>
                      setFeatureProperties(event.target.value)
                    }
                    spellCheck={false}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-[#075985]"
                  />

                  <button
                    type="button"
                    onClick={saveFeatureDetails}
                    className="mt-2 w-full rounded-lg border border-[#075985] px-3 py-2 text-sm font-medium text-[#075985] hover:bg-blue-50"
                  >
                    Apply Feature Details
                  </button>
                </>
              ) : (
                <p className="text-xs leading-5 text-slate-500">
                  Select a feature on the map or draw a new one to add its details.
                  Feature properties are edited as JSON key/value data.
                </p>
              )}
            </section>
          </aside>
        </div>
      </div>
    </main>
  )
}
