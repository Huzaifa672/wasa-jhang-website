
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

const BUCKET = 'project-photos';
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const createGroup = () => ({
  key: crypto.randomUUID(),
  id: null,
  title: '',
  description: '',
  photos: [],
  newFiles: [],
});

const EMPTY_FORM = {
  title: '',
  description: '',
  is_published: false,
  groups: [],
};

function storagePathFromUrl(url) {
  if (!url) return null;

  const marker = `/storage/v1/object/public/${BUCKET}/`;
  const index = url.indexOf(marker);

  if (index === -1) return null;

  return decodeURIComponent(url.slice(index + marker.length));
}

function sortProject(project) {
  return {
    ...project,
    project_groups: [...(project.project_groups || [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((group) => ({
        ...group,
        project_photos: [...(group.project_photos || [])]
          .sort((a, b) => a.sort_order - b.sort_order),
      })),
  };
}

function PhotoLabelSelect({ value, onChange }) {
  return (
    <select
      value={value || ''}
      onChange={(event) => onChange(event.target.value)}
      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-normal"
    >
      <option value="">No label</option>
      <option value="Before">Before</option>
      <option value="After">After</option>
      <option value="Other">Other</option>
    </select>
  );
}

function ManageProjects() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [projects, setProjects] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;

    async function initialise() {
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
          navigate('/admin-login', { replace: true });
          return;
        }

        const { data: admin, error: adminError } = await supabase
          .from('admin_users')
          .select('user_id')
          .eq('user_id', user.id)
          .maybeSingle();

        if (adminError || !admin) {
          await supabase.auth.signOut();
          navigate('/admin-login', { replace: true });
          return;
        }

        if (active) await loadProjects(active);
      } catch {
        if (active) {
          setError('Unable to verify admin access. Please sign in again.');
          setLoading(false);
        }
      }
    }

    initialise();

    return () => {
      active = false;
    };
  }, [navigate]);

  async function loadProjects(active = true) {
    const { data, error: loadError } = await supabase
      .from('projects')
      .select(`
        *,
        project_groups (
          *,
          project_photos (*)
        )
      `)
      .order('sort_order', { ascending: true });

    if (!active) return;

    if (loadError) {
      setError(`Unable to load projects: ${loadError.message}`);
    } else {
      setProjects((data || []).map(sortProject));
    }

    setLoading(false);
  }

  function resetForm() {
    setForm({
      ...EMPTY_FORM,
      groups: [],
    });
    setEditingId(null);
    setError('');
    setMessage('');
  }

  function updateField(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function editProject(project) {
    setError('');
    setMessage('');
    setEditingId(project.id);

    const groups = (project.project_groups || []).map((group) => ({
      key: group.id,
      id: group.id,
      title: group.title || '',
      description: group.description || '',
      photos: (group.project_photos || []).map((photo) => ({
        ...photo,
        deleted: false,
      })),
      newFiles: [],
    }));

    setForm({
      title: project.title || '',
      description: project.description || '',
      is_published: project.is_published,
      groups: groups.length ? groups : [createGroup()],
    });

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function addGroup() {
    setForm((previous) => ({
      ...previous,
      groups: [...previous.groups, createGroup()],
    }));
  }

  function updateGroup(key, field, value) {
    setForm((previous) => ({
      ...previous,
      groups: previous.groups.map((group) =>
        group.key === key
          ? { ...group, [field]: value }
          : group
      ),
    }));
  }

  function removeGroup(key) {
    const group = form.groups.find((item) => item.key === key);

    const hasContent =
      group?.photos?.some((photo) => !photo.deleted) ||
      group?.newFiles?.length;

    if (
      hasContent &&
      !window.confirm(
        'Remove this group and all its photos from this project?'
      )
    ) {
      return;
    }

    setForm((previous) => ({
      ...previous,
      groups: previous.groups.filter((group) => group.key !== key),
    }));
  }

  function addPhotos(key, fileList) {
    const selectedFiles = Array.from(fileList || []);

    const invalidType = selectedFiles.find(
      (file) => !ALLOWED_TYPES.includes(file.type)
    );

    if (invalidType) {
      setError('Only JPG, PNG and WebP images are allowed.');
      return;
    }

    const oversized = selectedFiles.find(
      (file) => file.size > MAX_FILE_SIZE
    );

    if (oversized) {
      setError('Each image must be 5 MB or smaller.');
      return;
    }

    setError('');

    setForm((previous) => ({
      ...previous,
      groups: previous.groups.map((group) =>
        group.key === key
          ? {
              ...group,
              newFiles: [
                ...group.newFiles,
                ...selectedFiles.map((file) => ({
                  file,
                  label: '',
                })),
              ],
            }
          : group
      ),
    }));
  }

  function updateExistingPhotoLabel(groupKey, photoId, label) {
    setForm((previous) => ({
      ...previous,
      groups: previous.groups.map((group) =>
        group.key === groupKey
          ? {
              ...group,
              photos: group.photos.map((photo) =>
                photo.id === photoId
                  ? { ...photo, label }
                  : photo
              ),
            }
          : group
      ),
    }));
  }

  function updateNewPhotoLabel(groupKey, index, label) {
    setForm((previous) => ({
      ...previous,
      groups: previous.groups.map((group) =>
        group.key === groupKey
          ? {
              ...group,
              newFiles: group.newFiles.map((item, fileIndex) =>
                fileIndex === index
                  ? { ...item, label }
                  : item
              ),
            }
          : group
      ),
    }));
  }

  function removeExistingPhoto(groupKey, photoId) {
    setForm((previous) => ({
      ...previous,
      groups: previous.groups.map((group) =>
        group.key === groupKey
          ? {
              ...group,
              photos: group.photos.map((photo) =>
                photo.id === photoId
                  ? { ...photo, deleted: true }
                  : photo
              ),
            }
          : group
      ),
    }));
  }

  function removeNewPhoto(groupKey, index) {
    setForm((previous) => ({
      ...previous,
      groups: previous.groups.map((group) =>
        group.key === groupKey
          ? {
              ...group,
              newFiles: group.newFiles.filter(
                (_, fileIndex) => fileIndex !== index
              ),
            }
          : group
      ),
    }));
  }

  async function uploadPhoto(file, projectId, groupId) {
    const safeName = file.name
      .normalize('NFKD')
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/-+/g, '-');

    const path = `${projectId}/${groupId}/${crypto.randomUUID()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(path);

    return data.publicUrl;
  }

  async function deleteStorageFiles(urls) {
    const paths = [...new Set(urls.map(storagePathFromUrl).filter(Boolean))];

    if (!paths.length) return;

    const { error: storageError } = await supabase.storage
      .from(BUCKET)
      .remove(paths);

    if (storageError) {
      throw new Error(
        `Database updated, but some image files could not be removed: ${storageError.message}`
      );
    }
  }

  async function saveProject(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!form.title.trim()) {
      setError('Please enter the project title.');
      return;
    }

    if (!form.groups.length) {
      setError('Please add at least one photo group.');
      return;
    }

    if (form.groups.some((group) => !group.title.trim())) {
      setError('Every photo group must have a title.');
      return;
    }

    setSaving(true);

    try {
      const projectPayload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        is_published: form.is_published,
        updated_at: new Date().toISOString(),
      };

      let projectId = editingId;

      if (editingId) {
        const { error: updateError } = await supabase
          .from('projects')
          .update(projectPayload)
          .eq('id', editingId);

        if (updateError) throw updateError;
      } else {
        const { data, error: insertError } = await supabase
          .from('projects')
          .insert({
            ...projectPayload,
            sort_order: projects.length,
          })
          .select('id')
          .single();

        if (insertError) throw insertError;
        projectId = data.id;
      }

      const originalProject = projects.find(
        (project) => project.id === editingId
      );

      const originalGroups = originalProject?.project_groups || [];

      const keptGroupIds = form.groups
        .filter((group) => group.id)
        .map((group) => group.id);

      const removedGroups = originalGroups.filter(
        (group) => !keptGroupIds.includes(group.id)
      );

      const removedGroupUrls = removedGroups.flatMap((group) =>
        (group.project_photos || []).map((photo) => photo.image_url)
      );

      if (removedGroups.length) {
        const { error: removeGroupsError } = await supabase
          .from('project_groups')
          .delete()
          .in(
            'id',
            removedGroups.map((group) => group.id)
          );

        if (removeGroupsError) throw removeGroupsError;
      }

      for (
        let groupIndex = 0;
        groupIndex < form.groups.length;
        groupIndex++
      ) {
        const group = form.groups[groupIndex];

        const groupPayload = {
          project_id: projectId,
          title: group.title.trim(),
          description: group.description.trim() || null,
          sort_order: groupIndex,
        };

        let groupId = group.id;

        if (groupId) {
          const { error: groupUpdateError } = await supabase
            .from('project_groups')
            .update(groupPayload)
            .eq('id', groupId);

          if (groupUpdateError) throw groupUpdateError;
        } else {
          const { data, error: groupInsertError } = await supabase
            .from('project_groups')
            .insert(groupPayload)
            .select('id')
            .single();

          if (groupInsertError) throw groupInsertError;
          groupId = data.id;
        }

        const deletedPhotos = group.photos.filter(
          (photo) => photo.deleted
        );

        if (deletedPhotos.length) {
          const { error: deletePhotosError } = await supabase
            .from('project_photos')
            .delete()
            .in(
              'id',
              deletedPhotos.map((photo) => photo.id)
            );

          if (deletePhotosError) throw deletePhotosError;

          await deleteStorageFiles(
            deletedPhotos.map((photo) => photo.image_url)
          );
        }

        const remainingPhotos = group.photos.filter(
          (photo) => !photo.deleted
        );

        for (
          let photoIndex = 0;
          photoIndex < remainingPhotos.length;
          photoIndex++
        ) {
          const photo = remainingPhotos[photoIndex];

          const { error: photoUpdateError } = await supabase
            .from('project_photos')
            .update({
              sort_order: photoIndex,
              label: photo.label || null,
            })
            .eq('id', photo.id);

          if (photoUpdateError) throw photoUpdateError;
        }

        for (
          let fileIndex = 0;
          fileIndex < group.newFiles.length;
          fileIndex++
        ) {
          const item = group.newFiles[fileIndex];

          const imageUrl = await uploadPhoto(
            item.file,
            projectId,
            groupId
          );

          const { error: photoInsertError } = await supabase
            .from('project_photos')
            .insert({
              group_id: groupId,
              image_url: imageUrl,
              alt_text: item.file.name,
              label: item.label || null,
              sort_order: remainingPhotos.length + fileIndex,
            });

          if (photoInsertError) throw photoInsertError;
        }
      }

      if (removedGroupUrls.length) {
        await deleteStorageFiles(removedGroupUrls);
      }

      setForm({
        ...EMPTY_FORM,
        groups: [],
      });

      setEditingId(null);

      setMessage(
        editingId
          ? 'Project updated successfully.'
          : 'Project created successfully.'
      );

      setLoading(true);
      await loadProjects();
    } catch (saveError) {
      setError(saveError.message || 'Unable to save project.');
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(project) {
    setError('');
    setMessage('');

    const nextValue = !project.is_published;

    const { error: updateError } = await supabase
      .from('projects')
      .update({
        is_published: nextValue,
        updated_at: new Date().toISOString(),
      })
      .eq('id', project.id);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setMessage(
      nextValue
        ? 'Project published successfully.'
        : 'Project hidden from the public website.'
    );

    await loadProjects();
  }

  async function deleteProject(project) {
    const confirmed = window.confirm(
      `Permanently delete "${project.title}" and all its groups and photos? This cannot be undone.`
    );

    if (!confirmed) return;

    setError('');
    setMessage('');

    try {
      const photoUrls = (project.project_groups || []).flatMap((group) =>
        (group.project_photos || []).map((photo) => photo.image_url)
      );

      const { error: deleteError } = await supabase
        .from('projects')
        .delete()
        .eq('id', project.id);

      if (deleteError) throw deleteError;

      await deleteStorageFiles(photoUrls);

      if (editingId === project.id) resetForm();

      setMessage('Project and its records deleted successfully.');
      await loadProjects();
    } catch (deleteError) {
      setError(deleteError.message || 'Unable to delete project.');
    }
  }

  const visibleProjects = projects.filter((project) => {
    if (filter === 'all') return true;
    if (filter === 'published') return project.is_published;
    return !project.is_published;
  });

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="bg-gradient-to-r from-[#061D33] to-[#075985] px-5 py-7 text-white sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-200">
              WASA Jhang
            </p>

            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
              Manage Projects
            </h1>

            <p className="mt-2 text-sm text-sky-100">
              Create projects and manage their photographs.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="rounded-lg border border-white/30 px-4 py-2.5 text-sm font-semibold hover:bg-white/10"
          >
            ← Dashboard
          </button>
        </div>
      </header>

      <section className="mx-auto max-w-7xl space-y-8 px-5 py-8 sm:px-8">
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            {error}
          </p>
        )}

        {message && (
          <p
            role="status"
            className="rounded-lg border border-teal-200 bg-teal-50 p-4 text-sm text-teal-800"
          >
            {message}
          </p>
        )}

        <form
          onSubmit={saveProject}
          className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-[#061D33]">
              {editingId ? 'Edit Project' : 'Create Project'}
            </h2>

            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-sm font-semibold text-slate-600 underline"
              >
                Cancel editing
              </button>
            )}
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700 md:col-span-2">
              Project title *
              <input
                required
                name="title"
                value={form.title}
                onChange={updateField}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                placeholder="Enter official project title"
              />
            </label>

            <label className="text-sm font-semibold text-slate-700 md:col-span-2">
              Project description
              <textarea
                name="description"
                rows="3"
                value={form.description}
                onChange={updateField}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                placeholder="Enter project details"
              />
            </label>

            <label className="flex items-center gap-3 text-sm font-semibold text-slate-700 md:col-span-2">
              <input
                type="checkbox"
                checked={form.is_published}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    is_published: event.target.checked,
                  }))
                }
                className="h-4 w-4 accent-teal-700"
              />
              Publish this project on the public website
            </label>
          </div>

          <div className="space-y-5 border-t border-slate-200 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#061D33]">
                  Project Photo Groups
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  Add separate groups such as different work locations or project activities.
                </p>
              </div>

              <button
                type="button"
                onClick={addGroup}
                className="rounded-lg border border-[#075985] px-4 py-2.5 text-sm font-semibold text-[#075985] hover:bg-sky-50"
              >
                + Add Photo Group
              </button>
            </div>

            {form.groups.length === 0 && (
              <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">
                No photo groups added. Add at least one group.
              </p>
            )}

            {form.groups.map((group, groupIndex) => (
              <div
                key={group.key}
                className="space-y-4 rounded-xl border border-slate-200 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="font-bold text-[#073B5C]">
                    Photo Group {groupIndex + 1}
                  </h4>

                  <button
                    type="button"
                    onClick={() => removeGroup(group.key)}
                    className="text-sm font-semibold text-red-600 hover:underline"
                  >
                    Remove Group
                  </button>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <label className="text-sm font-semibold text-slate-700">
                    Group title *
                    <input
                      required
                      value={group.title}
                      onChange={(event) =>
                        updateGroup(group.key, 'title', event.target.value)
                      }
                      className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                      placeholder="e.g. Boundary Wall & Generator Room"
                    />
                  </label>

                  <label className="text-sm font-semibold text-slate-700">
                    Group description
                    <input
                      value={group.description}
                      onChange={(event) =>
                        updateGroup(group.key, 'description', event.target.value)
                      }
                      className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
                      placeholder="Optional description"
                    />
                  </label>
                </div>

                <div>
                  <p className="text-sm font-semibold text-slate-700">
                    Upload photographs
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    JPG, PNG or WebP. Maximum 5 MB per image.
                  </p>

                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(event) => {
                      addPhotos(group.key, event.target.files);
                      event.target.value = '';
                    }}
                    className="mt-3 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#075985] file:px-4 file:py-2.5 file:font-semibold file:text-white hover:file:bg-[#061D33]"
                  />
                </div>

                {group.photos.some((photo) => !photo.deleted) && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {group.photos
                      .filter((photo) => !photo.deleted)
                      .map((photo) => (
                        <div
                          key={photo.id}
                          className="overflow-hidden rounded-lg border border-slate-200"
                        >
                          <img
                            src={photo.image_url}
                            alt={photo.alt_text || 'Project photograph'}
                            className="h-36 w-full object-cover"
                          />

                          <div className="space-y-2 p-3">
                            <p className="truncate text-xs text-slate-600">
                              {photo.alt_text || 'Project photograph'}
                            </p>

                            <label className="block text-xs font-semibold text-slate-700">
                              Photo label
                              <PhotoLabelSelect
                                value={photo.label}
                                onChange={(label) =>
                                  updateExistingPhotoLabel(
                                    group.key,
                                    photo.id,
                                    label
                                  )
                                }
                              />
                            </label>

                            <button
                              type="button"
                              onClick={() =>
                                removeExistingPhoto(group.key, photo.id)
                              }
                              className="text-xs font-semibold text-red-600"
                            >
                              Remove Photo
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                )}

                {group.newFiles.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-sm font-semibold text-slate-700">
                      New photos selected
                    </p>

                    {group.newFiles.map((item, fileIndex) => (
                      <div
                        key={`${item.file.name}-${fileIndex}`}
                        className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2"
                      >
                        <div className="min-w-0">
                          <p className="break-all text-sm text-slate-700">
                            {item.file.name}
                          </p>

                          <p className="mt-1 text-xs text-slate-500">
                            {(item.file.size / 1024 / 1024).toFixed(2)} MB
                          </p>
                        </div>

                        <div className="flex items-end gap-2">
                          <label className="flex-1 text-xs font-semibold text-slate-700">
                            Photo label
                            <PhotoLabelSelect
                              value={item.label}
                              onChange={(label) =>
                                updateNewPhotoLabel(
                                  group.key,
                                  fileIndex,
                                  label
                                )
                              }
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() =>
                              removeNewPhoto(group.key, fileIndex)
                            }
                            className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-5">
            <button
              disabled={saving}
              type="submit"
              className="rounded-lg bg-[#075985] px-5 py-3 text-sm font-semibold text-white hover:bg-[#061D33] disabled:opacity-60"
            >
              {saving
                ? 'Saving...'
                : editingId
                  ? 'Save Changes'
                  : 'Create Project'}
            </button>

            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Clear Form
            </button>
          </div>
        </form>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-[#061D33]">
              Project Records
            </h2>

            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="all">All projects</option>
              <option value="published">Published</option>
              <option value="hidden">Hidden / Draft</option>
            </select>
          </div>

          {loading ? (
            <p className="py-8 text-sm text-slate-600">
              Loading projects...
            </p>
          ) : visibleProjects.length === 0 ? (
            <p className="py-8 text-sm text-slate-600">
              No project records found.
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {visibleProjects.map((project) => {
                const photoCount = (project.project_groups || []).reduce(
                  (total, group) =>
                    total + (group.project_photos || []).length,
                  0
                );

                return (
                  <article
                    key={project.id}
                    className="rounded-xl border border-slate-200 p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-bold uppercase ${
                            project.is_published
                              ? 'bg-teal-50 text-teal-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {project.is_published ? 'Published' : 'Hidden / Draft'}
                        </span>

                        <h3 className="mt-3 break-words font-bold text-slate-900">
                          {project.title}
                        </h3>

                        {project.description && (
                          <p className="mt-1 text-sm text-slate-600">
                            {project.description}
                          </p>
                        )}

                        <p className="mt-2 text-xs text-slate-500">
                          {(project.project_groups || []).length} photo group(s)
                          {' · '}
                          {photoCount} photo(s)
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => editProject(project)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-50"
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => togglePublish(project)}
                        className={`rounded-lg px-3 py-2 text-sm font-semibold text-white ${
                          project.is_published
                            ? 'bg-amber-600 hover:bg-amber-700'
                            : 'bg-teal-700 hover:bg-teal-800'
                        }`}
                      >
                        {project.is_published ? 'Hide Project' : 'Publish'}
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteProject(project)}
                        className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}

export default ManageProjects;
