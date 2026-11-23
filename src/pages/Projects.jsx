
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

function ProjectPhoto({ photo }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
      <img
        src={photo.image_url}
        alt={photo.alt_text || photo.label || 'WASA Jhang project photograph'}
        loading="lazy"
        className="h-44 w-full object-cover sm:h-52"
      />

      {photo.label && (
        <div className="border-t border-slate-200 px-3 py-2 text-sm font-medium text-slate-600">
          {photo.label}
        </div>
      )}
    </div>
  )
}

function Projects() {
  const [projects, setProjects] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let isMounted = true

    async function fetchProjects() {
      setLoading(true)
      setError('')

      const { data, error } = await supabase
        .from('projects')
        .select(`
          id,
          title,
          description,
          sort_order,
          project_groups (
            id,
            title,
            description,
            sort_order,
            project_photos (
              id,
              image_url,
              alt_text,
              label,
              sort_order
            )
          )
        `)
        .eq('is_published', true)
        .order('sort_order', { ascending: true })

      if (!isMounted) return

      if (error) {
        console.error('Projects loading error:', error)
        setError('Projects load nahi ho sake. Please try again later.')
        setProjects([])
      } else {
        const sortedProjects = (data || []).map((project) => ({
          ...project,
          project_groups: [...(project.project_groups || [])]
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((group) => ({
              ...group,
              project_photos: [...(group.project_photos || [])].sort(
                (a, b) => a.sort_order - b.sort_order
              ),
            })),
        }))

        setProjects(sortedProjects)
      }

      setLoading(false)
    }

    fetchProjects()

    return () => {
      isMounted = false
    }
  }, [])

  return (
    <main className="min-h-screen bg-slate-50">
      <section className="bg-gradient-to-r from-[#061D33] to-[#075985] px-4 py-12 text-white sm:py-16">
        <div className="mx-auto max-w-7xl">
          <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-cyan-200">
            WASA Jhang
          </p>

          <h1 className="text-3xl font-bold sm:text-4xl">
            Our Projects
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-200 sm:text-base">
            View project photographs and available tender information for
            WASA Jhang.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:py-12">

        {loading && (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm font-medium text-slate-600">
              Loading projects...
            </p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        {!loading && !error && projects.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <h2 className="text-xl font-semibold text-[#061D33]">
              No Projects Available
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Projects will be displayed here when they are published by
              WASA Jhang.
            </p>
          </div>
        )}

        {!loading && !error && projects.map((project) => (
          <article
            key={project.id}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="border-b border-slate-200 p-5 sm:p-6">
              <h2 className="text-xl font-bold text-[#061D33] sm:text-2xl">
                {project.title}
              </h2>

              {project.description && (
                <p className="mt-2 text-sm leading-6 text-slate-600 sm:text-base">
                  {project.description}
                </p>
              )}
            </div>

            {project.project_groups?.length > 0 && (
              <div className="space-y-7 p-5 sm:p-6">
                {project.project_groups.map((group) => (
                  <section key={group.id}>
                    <div className="mb-4">
                      <h3 className="text-lg font-semibold text-[#073B5C]">
                        {group.title}
                      </h3>

                      {group.description && (
                        <p className="mt-2 text-sm leading-6 text-slate-600">
                          {group.description}
                        </p>
                      )}
                    </div>

                    {group.project_photos?.length > 0 ? (
                      <div className="grid gap-4 sm:grid-cols-2">
                        {group.project_photos.map((photo) => (
                          <ProjectPhoto
                            key={photo.id}
                            photo={photo}
                          />
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-500">
                        No photographs available in this section.
                      </p>
                    )}
                  </section>
                ))}
              </div>
            )}
          </article>
        ))}

        <div className="rounded-xl bg-[#073B5C] p-6 text-center text-white">
          <h2 className="text-xl font-bold">
            Need More Information?
          </h2>

          <p className="mt-2 text-sm leading-6 text-slate-200">
            Contact WASA Jhang for project-related enquiries.
          </p>

          <Link
            to="/contact"
            className="mt-4 inline-flex rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#073B5C] transition hover:bg-slate-100"
          >
            Contact Us
          </Link>
        </div>

        <p className="text-xs leading-5 text-slate-500">
          Photographs are displayed for project reference.
        </p>
      </section>
    </main>
  )
}

export default Projects
