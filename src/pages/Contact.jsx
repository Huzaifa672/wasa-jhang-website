
import { Link } from 'react-router-dom'

function Contact() {
  const officeAddress =
    'Kachehry Road, Jhang Sadar Civil Lines, Jhang Sadar, Pakistan, 35200'

  const mapUrl =
    'https://www.google.com/maps/place/WASA+Jhang/@31.2693444,72.3219953,17z'

  const mapEmbedUrl =
    'https://maps.google.com/maps?q=31.2693398,72.3245702&z=17&output=embed'

  const contactDetails = [
    {
      label: 'Mobile',
      value: '+92 317 8600047',
      href: 'tel:+923178600047',
      icon: '📱',
      color: 'bg-[#075985]',
    },
    {
      label: 'PTCL',
      value: '047-9200329',
      href: 'tel:0479200329',
      icon: '☎',
      color: 'bg-[#0F766E]',
    },
    {
      label: 'Email Address',
      value: 'wasajhang@gmail.com',
      href: 'mailto:wasajhang@gmail.com',
      icon: '✉',
      color: 'bg-[#082F49]',
    },
  ]

  return (
    <main className="min-h-screen bg-slate-50">

      {/* PAGE HEADER */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#061D33] via-[#073B5C] to-[#075985] px-6 py-12 text-white md:py-14">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full border border-white/10" />
        <div className="absolute -bottom-32 left-10 h-64 w-64 rounded-full bg-teal-300/10 blur-3xl" />

        <div className="relative mx-auto max-w-7xl">
          <div className="flex items-center gap-3">
            <span className="h-px w-10 bg-teal-300" />
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-200">
              WASA Jhang
            </p>
          </div>

          <h1 className="mt-4 text-4xl font-bold tracking-tight md:text-5xl">
            Contact Us
          </h1>

          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-200 md:text-lg">
            Get in touch with WASA Jhang for information, complaints and
            citizen service inquiries.
          </p>
        </div>
      </section>

      {/* CONTACT INFORMATION */}
      <section className="bg-white px-6 py-12 md:py-16">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">

            {/* LEFT SIDE */}
            <div>
              <div className="flex items-center gap-3">
                <span className="h-px w-8 bg-teal-600" />
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">
                  Get In Touch
                </p>
              </div>

              <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
                Contact Information
              </h2>

              <p className="mt-4 max-w-xl text-sm leading-7 text-slate-600 md:text-base">
                For general information, complaints and citizen services,
                please use the official WASA channels or contact the relevant
                office.
              </p>

              <div className="mt-7 space-y-4">

                {/* OFFICE DETAILS */}
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-md transition hover:shadow-lg">

                  <div className="bg-gradient-to-r from-[#061D33] to-[#075985] p-5 text-white">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-white/15 text-2xl">
                        🏢
                      </div>
                      <div>
                        <h3 className="text-lg font-bold">
                          WASA Jhang Office
                        </h3>
                        <p className="text-sm text-sky-100">
                          Official Contact Information
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4 p-5">

                    {/* ADDRESS */}
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">📍</span>
                        <h4 className="font-bold text-[#061D33]">
                          Office Address
                        </h4>
                      </div>

                      <p className="mt-2 text-sm font-medium leading-6 text-slate-700">
                        {officeAddress}
                      </p>

                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-flex items-center rounded-md bg-[#075985] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#061D33]"
                      >
                        View on Google Maps →
                      </a>
                    </div>

                    {/* HIGHLIGHTED CONTACT DETAILS */}
                    <div className="grid gap-3 sm:grid-cols-2">

                      {contactDetails.map((item) => (
                        <a
                          key={item.label}
                          href={item.href}
                          className={`${item.color} rounded-lg p-4 text-white shadow-md transition hover:-translate-y-1 hover:shadow-lg ${
                            item.label === 'Email Address' ? 'sm:col-span-2' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-xl">{item.icon}</span>
                            <span className="text-xs font-bold uppercase tracking-wider text-white/80">
                              {item.label}
                            </span>
                          </div>

                          <p className="mt-2 break-words text-base font-extrabold tracking-wide text-white sm:text-lg">
                            {item.value}
                          </p>
                        </a>
                      ))}

                    </div>

                    {/* OFFICE HOURS */}
                    <div className="flex items-center gap-3 rounded-lg border border-teal-200 bg-teal-50 p-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F766E] text-xl text-white">
                        🕒
                      </div>

                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                          Office Hours
                        </p>
                        <p className="mt-1 text-sm font-bold text-[#061D33]">
                          Monday – Saturday
                        </p>
                        <p className="text-sm font-semibold text-slate-700">
                          9:00 AM – 5:00 PM
                        </p>
                      </div>
                    </div>

                  </div>
                </div>

                {/* HELPLINE */}
                <div className="overflow-hidden rounded-xl bg-gradient-to-r from-[#064E3B] to-[#0F766E] p-5 text-white shadow-md transition hover:shadow-lg">
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/15 text-2xl">
                      ☎
                    </div>

                    <div>
                      <h3 className="font-bold">
                        WASA Helpline
                      </h3>
                      <p className="mt-1 text-sm text-teal-50">
                        For water and sanitation complaints and assistance.
                      </p>
                      <a
                        href="tel:1334"
                        className="mt-2 inline-block text-2xl font-extrabold tracking-wider text-white hover:text-teal-100"
                      >
                        1334
                      </a>
                    </div>
                  </div>
                </div>

                {/* ONLINE SERVICES */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-sky-300 hover:shadow-md">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#075985] text-xl text-white">
                      🌐
                    </div>

                    <div>
                      <h3 className="font-bold text-[#061D33]">
                        Online Services
                      </h3>

                      <p className="mt-1 text-sm leading-6 text-slate-600">
                        Access available citizen services and official
                        government platforms through our Services page.
                      </p>

                      <Link
                        to="/services"
                        className="mt-3 inline-block rounded-md bg-[#075985] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#061D33]"
                      >
                        View Services →
                      </Link>
                    </div>
                  </div>
                </div>

              </div>

              {/* CITIZEN SUPPORT */}
              <div className="mt-5 rounded-xl border-l-4 border-[#0F766E] bg-teal-50 p-5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
                  Citizen Support
                </p>

                <p className="mt-2 text-sm leading-7 text-slate-700">
                  For service-related information, complaints or general
                  inquiries, please use the appropriate official WASA
                  channel.
                </p>
              </div>
            </div>

            {/* RIGHT SIDE: INQUIRY INFORMATION */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 shadow-sm md:p-8">

              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-gradient-to-br from-[#075985] to-[#0F766E] text-xl font-bold text-white">
                  ?
                </div>

                <div>
                  <h2 className="text-2xl font-bold text-[#061D33]">
                    Send an Inquiry
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    Share your general inquiry with WASA Jhang.
                  </p>
                </div>
              </div>

              <div className="mt-7 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">

                <div className="bg-gradient-to-r from-[#061D33] to-[#075985] p-5 text-white">
                  <h3 className="font-bold">
                    How Can We Assist You?
                  </h3>
                  <p className="mt-1 text-sm text-sky-100">
                    Official communication channels
                  </p>
                </div>

                <div className="p-6">
                  <p className="text-sm leading-7 text-slate-600">
                    For complaints and service requests, please use the
                    official online services or WASA helpline. General
                    contact information can be obtained through the
                    relevant WASA office.
                  </p>

                  <div className="mt-6 grid gap-3 sm:grid-cols-2">
                    <Link
                      to="/services"
                      className="rounded-lg bg-[#075985] px-4 py-3 text-center text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#061D33]"
                    >
                      View Services →
                    </Link>

                    <a
                      href="tel:1334"
                      className="rounded-lg bg-[#0F766E] px-4 py-3 text-center text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#064E3B]"
                    >
                      Call 1334
                    </a>
                  </div>
                </div>
              </div>

              <div className="mt-5 rounded-xl border-l-4 border-[#075985] bg-white px-5 py-4 shadow-sm">
                <p className="text-xs font-semibold leading-6 text-slate-600">
                  Online complaint and service submission should be made
                  through the official service platforms provided on the
                  Services page.
                </p>
              </div>

            </div>
          </div>
        </div>
      </section>

      {/* OFFICE LOCATION MAP */}
      <section className="border-t border-slate-200 bg-slate-50 px-6 py-12 md:py-16">
        <div className="mx-auto max-w-7xl">

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex items-center gap-3">
                <span className="h-px w-8 bg-teal-600" />
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">
                  Find Our Office
                </p>
              </div>

              <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#061D33]">
                Office Location Map
              </h2>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                {officeAddress}
              </p>
            </div>

            <a
              href={mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-fit rounded-lg bg-[#075985] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#061D33]"
            >
              Get Directions →
            </a>
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-md">
            <iframe
              title="WASA Jhang Office Location Map"
              src={mapEmbedUrl}
              width="100%"
              height="420"
              style={{ border: 0 }}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>
      </section>

      {/* BOTTOM CTA */}
      <section className="border-t border-slate-200 bg-white px-6 py-10 md:py-12">
        <div className="mx-auto max-w-7xl">
          <div className="rounded-2xl bg-gradient-to-r from-[#061D33] via-[#073B5C] to-[#075985] px-6 py-8 shadow-lg md:px-8">

            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">

              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-200">
                  WASA Jhang
                </p>

                <h2 className="mt-2 text-2xl font-bold text-white">
                  Need assistance with a WASA service?
                </h2>

                <p className="mt-2 text-sm leading-6 text-sky-100">
                  Explore available citizen services and official service
                  information.
                </p>
              </div>

              <Link
                to="/services"
                className="w-fit rounded-lg bg-white px-5 py-3 text-sm font-bold text-[#061D33] shadow-md transition hover:-translate-y-0.5 hover:bg-teal-50"
              >
                View Services →
              </Link>

            </div>
          </div>
        </div>
      </section>

    </main>
  )
}

export default Contact
