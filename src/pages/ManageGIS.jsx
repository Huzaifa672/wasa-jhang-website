
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const BUCKET = 'gis-data'
const MAX_FILE_SIZE = 10 * 1024 * 1024

const CATEGORIES = [
  'Sewerage Network',
  'Disposal Stations',
  'WASA Jurisdiction',
  'Manholes',
  'Pipelines',
  'Other',
]

const EMPTY_FORM = {
  name: '',
  category: 'Sewerage Network',
  description: '',
  file: null,
  fileName: '',
  featureCount: 0,
  features: null,
}

function StatCard({ title, value, icon, color }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${color}`}>
          <span className="text-xl">{icon}</span>
        </div>
      </div>
      <p className="mt-3 text-3xl font-bold text-[#061D33]">{value}</p>
    </div>
  )
}

function formatDate(date) {
  if (!date) return 'N/A'

  return new Date(date).toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function validateGeoJSON(data) {
  let features = []

  if (data?.type === 'FeatureCollection' && Array.isArray(data.features)) {
    features = data.features
  } else if (data?.type === 'Feature') {
    features = [data]
  } else {
    throw new Error(
      'Invalid GeoJSON. Upload a FeatureCollection or Feature.'
    )
  }

  if (features.length === 0) {
    throw new Error('GeoJSON file contains no features.')
  }

  for (const feature of features) {
    if (
      feature?.type !== 'Feature' ||
      !feature.geometry ||
      typeof feature.geometry !== 'object' ||
      typeof feature.geometry.type !== 'string' ||
      !Array.isArray(feature.geometry.coordinates) &&
        feature.geometry.type !== 'GeometryCollection'
    ) {
      throw new Error('Invalid feature or geometry found in GeoJSON.')
    }

    if (
      feature.geometry.type === 'GeometryCollection' &&
      !Array.isArray(feature.geometry.geometries)
    ) {
      throw new Error('Invalid GeometryCollection.')
    }
  }

  return features
}

async function insertFeatures(layerId, features) {
  const rows = features.map((feature, index) => ({
    layer_id: layerId,
    feature_order: index,
    geometry: feature.geometry,
    properties: feature.properties || {},
  }))

  // Insert in batches to avoid very large requests.
  for (let i = 0; i < rows.length; i += 500) {
    const batch = rows.slice(i, i + 500)

    const { error } = await supabase
      .from('gis_features')
      .insert(batch)

    if (error) throw error
  }
}

export default function ManageGIS() {
  const fileRef = useRef(null)

  const [layers, setLayers] = useState([])
  const [form, setForm] = useState(EMPTY_FORM)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Fetch GIS layers from Supabase
  const fetchLayers = async () => {
    setLoading(true)
    setError('')

    try {
      const { data, error } = await supabase
        .from('gis_layers')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) throw error

      setLayers(data || [])
    } catch (err) {
      setError(err.message || 'Unable to load GIS layers.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchLayers()
  }, [])

  const activeLayers = layers.filter(
    layer => layer.is_visible
  ).length

  const totalFeatures = layers.reduce(
    (total, layer) => total + (layer.feature_count || 0),
    0
  )

  const filteredLayers = useMemo(() => {
    return layers.filter(layer => {
      const matchesSearch =
        layer.name.toLowerCase().includes(search.toLowerCase()) ||
        layer.category.toLowerCase().includes(search.toLowerCase())

      const matchesCategory =
        filter === 'All' || layer.category === filter

      return matchesSearch && matchesCategory
    })
  }, [layers, search, filter])

  const updateForm = (field, value) => {
    setForm(previous => ({
      ...previous,
      [field]: value,
    }))
  }

  const resetForm = () => {
    setForm(EMPTY_FORM)
    setEditingId(null)
    setError('')

    if (fileRef.current) {
      fileRef.current.value = ''
    }
  }

  const openAddForm = () => {
    resetForm()
    setSuccess('')
    setShowForm(true)
  }

  // Validate uploaded GeoJSON
  const handleFile = async event => {
    const file = event.target.files?.[0]

    if (!file) return

    setError('')
    setSuccess('')

    if (!/\.(geojson|json)$/i.test(file.name)) {
      setError('Only .geojson and .json files are supported.')
      event.target.value = ''
      return
    }

    if (file.size > MAX_FILE_SIZE) {
      setError('Maximum file size is 10 MB.')
      event.target.value = ''
      return
    }

    try {
      const content = await file.text()
      const data = JSON.parse(content)
      const features = validateGeoJSON(data)

      setForm(previous => ({
        ...previous,
        file,
        fileName: file.name,
        featureCount: features.length,
        features,
        name: previous.name ||
          file.name.replace(/\.(geojson|json)$/i, ''),
      }))

      setSuccess(
        `${features.length} geographical features validated successfully.`
      )
    } catch (err) {
      setError(err.message || 'Unable to validate GeoJSON file.')
      event.target.value = ''
    }
  }

  // Upload original GeoJSON to private Supabase Storage
  const uploadGeoJSON = async file => {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()

    if (userError) throw userError

    if (!user) {
      throw new Error('Admin session expired. Please login again.')
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')

    const storagePath =
      `${user.id}/${crypto.randomUUID()}-${safeName}`

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, file, {
        contentType: 'application/octet-stream',
        upsert: false,
      })

    if (error) throw error

    return storagePath
  }

  
// Save new or edited layer
const handleSubmit = async event => {
  event.preventDefault()

  setError('')
  setSuccess('')

  if (!form.name.trim()) {
    setError('Please enter a layer name.')
    return
  }

  if (!editingId && !form.file) {
    setError('Please upload a GeoJSON file.')
    return
  }

  if (form.file && !form.features?.length) {
    setError('Please select a valid GeoJSON file.')
    return
  }

  setSaving(true)

  let uploadedPath = null
  let replacementSuccessful = false

  try {
    const existingLayer = layers.find(
      layer => layer.id === editingId
    )

    // Upload new GeoJSON to private Storage
    if (form.file) {
      uploadedPath = await uploadGeoJSON(form.file)
    }

    if (editingId) {
      if (uploadedPath) {
        // Atomically replace old features and update layer metadata
        const { error: rpcError } = await supabase.rpc(
          'replace_gis_layer_features',
          {
            p_layer_id: editingId,
            p_name: form.name.trim(),
            p_category: form.category,
            p_description: form.description.trim(),
            p_file_name: form.fileName,
            p_storage_path: uploadedPath,
            p_features: form.features,
          }
        )

        if (rpcError) throw rpcError

        replacementSuccessful = true

        // Delete old Storage file only after successful RPC
        if (
          existingLayer?.storage_path &&
          existingLayer.storage_path !== uploadedPath
        ) {
          const { error: removeError } = await supabase.storage
            .from(BUCKET)
            .remove([existingLayer.storage_path])

          if (removeError) {
            console.error(
              'Old GIS file cleanup failed:',
              removeError
            )
          }
        }

      } else {
        // Metadata-only update when no new file is uploaded
        const { error: updateError } = await supabase
          .from('gis_layers')
          .update({
            name: form.name.trim(),
            category: form.category,
            description: form.description.trim(),
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingId)

        if (updateError) throw updateError
      }

      setSuccess('GIS layer updated successfully.')

    } else {
      // Create new GIS layer
      const layerData = {
        name: form.name.trim(),
        category: form.category,
        description: form.description.trim(),
        file_name: form.fileName,
        storage_path: uploadedPath,
        feature_count: form.featureCount,
        is_visible: true,
        is_published: false,
      }

      const { data: newLayer, error: insertError } = await supabase
        .from('gis_layers')
        .insert(layerData)
        .select()
        .single()

      if (insertError) throw insertError

      try {
        await insertFeatures(newLayer.id, form.features)
      } catch (featureError) {
        // Remove incomplete layer if feature insertion fails
        await supabase
          .from('gis_layers')
          .delete()
          .eq('id', newLayer.id)

        throw featureError
      }

      setSuccess(
        'GIS layer and geographical features saved successfully.'
      )
    }

    setShowForm(false)
    resetForm()

    await fetchLayers()

  } catch (err) {
    // Remove newly uploaded file only when replacement failed
    if (uploadedPath && !replacementSuccessful) {
      const { error: cleanupError } = await supabase.storage
        .from(BUCKET)
        .remove([uploadedPath])

      if (cleanupError) {
        console.error(
          'New GIS file cleanup failed:',
          cleanupError
        )
      }
    }

    setError(err.message || 'Unable to save GIS layer.')

  } finally {
    setSaving(false)
  }
}


  // Edit existing layer
  const editLayer = layer => {
    setForm({
      name: layer.name,
      category: layer.category,
      description: layer.description || '',
      file: null,
      fileName: layer.file_name || '',
      featureCount: layer.feature_count || 0,
      features: null,
    })

    setEditingId(layer.id)
    setError('')
    setSuccess('')
    setShowForm(true)
  }

  // Toggle layer visibility
  const toggleVisibility = async layer => {
    setError('')
    setSuccess('')

    const { error } = await supabase
      .from('gis_layers')
      .update({
        is_visible: !layer.is_visible,
        updated_at: new Date().toISOString(),
      })
      .eq('id', layer.id)

    if (error) {
      setError(error.message)
      return
    }

    setSuccess('Layer visibility updated.')
    await fetchLayers()
  }

  // Publish / Unpublish layer
  const togglePublish = async layer => {
    setError('')
    setSuccess('')

    const { error } = await supabase
      .from('gis_layers')
      .update({
        is_published: !layer.is_published,
        updated_at: new Date().toISOString(),
      })
      .eq('id', layer.id)

    if (error) {
      setError(error.message)
      return
    }

    setSuccess(
      layer.is_published
        ? 'GIS layer unpublished.'
        : 'GIS layer published.'
    )

    await fetchLayers()
  }

  // Delete layer and its original Storage file

  // Delete layer and its original Storage file
  const deleteLayer = async layer => {
    const confirmed = window.confirm(
      `Delete "${layer.name}" and all its geographical features?`
    )

    if (!confirmed) return

    setError('')
    setSuccess('')

    try {
      const { error: deleteError } = await supabase
        .from('gis_layers')
        .delete()
        .eq('id', layer.id)

      if (deleteError) throw deleteError

      let storageWarning = ''

      if (layer.storage_path) {
        const { error: storageError } = await supabase.storage
          .from(BUCKET)
          .remove([layer.storage_path])

        if (storageError) {
          storageWarning =
            'Layer deleted, but Storage cleanup failed: ' +
            storageError.message
        }
      }

      await fetchLayers()

      if (storageWarning) {
        setError(storageWarning)
      } else {
        setSuccess('GIS layer and its Storage file deleted successfully.')
      }

    } catch (err) {
      setError(err.message || 'Unable to delete GIS layer.')
    }
  }


  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl">

        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <span>Admin Dashboard</span>
              <span>/</span>
              <span className="text-[#075985]">GIS Management</span>
            </div>

            <h1 className="mt-2 text-2xl font-bold text-[#061D33] sm:text-3xl">
              GIS Management
            </h1>

            <p className="mt-2 text-sm text-slate-600">
              Manage geographical information and spatial data of WASA Jhang.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
  <Link
    to="/admin/manage-gis-editor"
    className="flex items-center justify-center gap-2 rounded-lg border border-[#075985] bg-white px-5 py-3 text-sm font-semibold text-[#075985] transition hover:bg-blue-50"
  >
    <span className="text-lg">⌖</span>
    GIS Map Editor
  </Link>

  <button
    onClick={openAddForm}
    className="flex items-center justify-center gap-2 rounded-lg bg-[#073B5C] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#075985]"
  >
    <span className="text-lg">+</span>
    Add New GIS Layer
  </button>
</div>
        </div>

        {/* Notifications */}
        {error && (
          <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {success}
          </div>
        )}

        {/* Statistics */}
        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total GIS Layers"
            value={layers.length}
            icon="▱"
            color="bg-blue-50 text-blue-700"
          />

          <StatCard
            title="Active Layers"
            value={activeLayers}
            icon="◉"
            color="bg-emerald-50 text-emerald-700"
          />

          <StatCard
            title="Uploaded Files"
            value={layers.filter(layer => layer.storage_path).length}
            icon="▤"
            color="bg-violet-50 text-violet-700"
          />

          <StatCard
            title="Mapped Features"
            value={totalFeatures.toLocaleString()}
            icon="⌖"
            color="bg-amber-50 text-amber-700"
          />
        </div>

        {/* Add / Edit Form */}
        {showForm && (
          <section className="mt-7 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">

            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div>
                <h2 className="font-bold text-[#061D33]">
                  {editingId ? 'Edit GIS Layer' : 'Add New GIS Layer'}
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Enter layer details and upload geographical data.
                </p>
              </div>

              <button
                onClick={() => {
                  setShowForm(false)
                  resetForm()
                }}
                className="rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-slate-200"
              >
                ✕ Close
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-5">

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Layer Name *
                  </label>

                  <input
                    type="text"
                    value={form.name}
                    onChange={e => updateForm('name', e.target.value)}
                    placeholder="e.g. Sewerage Network"
                    required
                    className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-[#075985] focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Layer Category *
                  </label>

                  <select
                    value={form.category}
                    onChange={e => updateForm('category', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm outline-none focus:border-[#075985]"
                  >
                    {CATEGORIES.map(category => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Description
                </label>

                <textarea
                  rows="3"
                  value={form.description}
                  onChange={e => updateForm('description', e.target.value)}
                  placeholder="Enter a short description..."
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-[#075985]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  GeoJSON File {editingId ? '(Optional: Replace existing file)' : '*'}
                </label>

                <div
                  onClick={() => fileRef.current?.click()}
                  className="cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-7 text-center transition hover:border-[#075985] hover:bg-blue-50"
                >
                  <div className="text-3xl text-[#075985]">⇧</div>

                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    Click to upload GeoJSON
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    .geojson or .json files · Maximum 10 MB
                  </p>

                  {form.fileName && (
                    <p className="mt-3 text-sm font-medium text-emerald-700">
                      ✓ {form.fileName}
                    </p>
                  )}
                </div>

                <input
                  ref={fileRef}
                  type="file"
                  accept=".geojson,.json,application/geo+json,application/json"
                  onChange={handleFile}
                  className="hidden"
                />

                {form.featureCount > 0 && (
                  <p className="mt-2 text-xs text-emerald-700">
                    Validated features: {form.featureCount}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false)
                    resetForm()
                  }}
                  className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#073B5C] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#075985] disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : editingId
                      ? 'Update Layer'
                      : 'Save GIS Layer'}
                </button>
              </div>

            </form>
          </section>
        )}

        {/* Layer Management */}
        <section className="mt-7 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">

          <div className="border-b border-slate-200 p-5">
            <h2 className="text-lg font-bold text-[#061D33]">
              GIS Layer Management
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              View and manage geographical data layers.
            </p>

            <div className="mt-5 flex flex-col gap-3 md:flex-row">
              <input
                type="search"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search GIS layers..."
                className="flex-1 rounded-lg border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-[#075985]"
              />

              <select
                value={filter}
                onChange={e => setFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#075985]"
              >
                <option value="All">All Categories</option>

                {CATEGORIES.map(category => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>

              <button
                onClick={fetchLayers}
                disabled={loading}
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-[#073B5C] hover:bg-slate-50 disabled:opacity-50"
              >
                ↻ Refresh
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">GIS Layer</th>
                  <th className="px-5 py-4 font-semibold">Category</th>
                  <th className="px-5 py-4 font-semibold">Features</th>
                  <th className="px-5 py-4 font-semibold">Visibility</th>
                  <th className="px-5 py-4 font-semibold">Publication</th>
                  <th className="px-5 py-4 font-semibold">Last Updated</th>
                  <th className="px-5 py-4 text-right font-semibold">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">

                {loading ? (
                  <tr>
                    <td colSpan="7" className="px-5 py-14 text-center text-slate-500">
                      Loading GIS layers...
                    </td>
                  </tr>
                ) : filteredLayers.map(layer => (
                  <tr key={layer.id} className="hover:bg-slate-50">

                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#073B5C]">
                        {layer.name}
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        {layer.file_name || 'No file'}
                      </p>
                    </td>

                    <td className="px-5 py-4 text-slate-600">
                      {layer.category}
                    </td>

                    <td className="px-5 py-4 font-medium text-slate-700">
                      {(layer.feature_count || 0).toLocaleString()}
                    </td>

                    <td className="px-5 py-4">
                      <button
                        onClick={() => toggleVisibility(layer)}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                          layer.is_visible
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {layer.is_visible ? '● Visible' : '○ Hidden'}
                      </button>
                    </td>

                    <td className="px-5 py-4">
                      <button
                        onClick={() => togglePublish(layer)}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                          layer.is_published
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {layer.is_published ? 'Published' : 'Draft'}
                      </button>
                    </td>

                    <td className="px-5 py-4 text-slate-500">
                      {formatDate(layer.updated_at)}
                    </td>

                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">

                        <button
                          onClick={() => editLayer(layer)}
                          className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-[#075985] hover:bg-blue-50"
                        >
                          Edit
                        </button>

                        <button
                          onClick={() => deleteLayer(layer)}
                          className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          Delete
                        </button>

                      </div>
                    </td>

                  </tr>
                ))}

                {!loading && filteredLayers.length === 0 && (
                  <tr>
                    <td colSpan="7" className="px-5 py-14 text-center">

                      <div className="text-4xl text-slate-300">⌖</div>

                      <p className="mt-3 font-semibold text-slate-600">
                        {layers.length === 0
                          ? 'No GIS layers added yet'
                          : 'No matching GIS layers found'}
                      </p>

                      <p className="mt-1 text-sm text-slate-400">
                        {layers.length === 0
                          ? 'Upload your first GeoJSON file to get started.'
                          : 'Try another search or category.'}
                      </p>

                      {layers.length === 0 && (
                        <button
                          onClick={openAddForm}
                          className="mt-4 rounded-lg bg-[#073B5C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#075985]"
                        >
                          + Add GIS Layer
                        </button>
                      )}

                    </td>
                  </tr>
                )}

              </tbody>
            </table>
          </div>

          <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 text-xs text-slate-500">
            Showing {filteredLayers.length} of {layers.length} GIS layers
          </div>
        </section>

        {/* Information */}
        <div className="mt-5 rounded-lg border border-blue-100 bg-blue-50 p-4">
          <p className="text-sm font-semibold text-[#073B5C]">
            GIS Data Information
          </p>

          <p className="mt-1 text-xs leading-5 text-slate-600">
            GeoJSON files are stored in the private Supabase Storage bucket.
            Layer information and geographical features are stored separately
            in the GIS database tables. Only authorized WASA administrators
            can manage GIS data.
          </p>
        </div>

      </div>
    </main>
  )
}
