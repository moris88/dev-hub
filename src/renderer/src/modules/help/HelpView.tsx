import { HELP_SECTIONS, type HelpSectionId } from '@shared/help'
import { useState } from 'react'
import { ListRow, listBox, navItem, PageHeader, SectionTitle } from '../../components/ui'

/** Guida dell'app: sezioni a sinistra, categorie e voci a destra. Tutto il testo è statico. */
export function HelpView() {
  const [activeId, setActiveId] = useState<HelpSectionId>('start')
  const section = HELP_SECTIONS.find((s) => s.id === activeId) ?? HELP_SECTIONS[0]
  if (!section) return null
  return (
    <div className="flex h-full min-h-0 flex-col px-6 py-5">
      <PageHeader title="Aiuto" />
      <div className="grid min-h-0 flex-1 gap-6 pt-4 md:grid-cols-[13rem_1fr]">
        <nav aria-label="Sezioni dell'aiuto" className="space-y-1 md:overflow-y-auto overflow-x-hidden">
          {HELP_SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-current={section.id === s.id ? 'page' : undefined}
              onClick={() => setActiveId(s.id)}
              className={navItem(section.id === s.id)}
            >
              {s.title}
            </button>
          ))}
        </nav>
        <div className="min-h-0 min-w-0 space-y-5 overflow-y-auto pr-2" key={section.id}>
          <div>
            <SectionTitle>{section.title}</SectionTitle>
            <p className="mt-1 text-slate-400 text-sm">{section.summary}</p>
          </div>
          {section.categories.map((category) => (
            <div key={category.title} className="space-y-2">
              <h3 className="font-medium text-slate-300 text-sm">{category.title}</h3>
              <ul className={listBox}>
                {category.items.map((item) => (
                  <ListRow
                    key={item.title}
                    wrap
                    title={item.title}
                    subtitle={
                      <span className="block space-y-1 text-slate-400">
                        {item.body.map((p) => (
                          <span key={p} className="block">
                            {p}
                          </span>
                        ))}
                      </span>
                    }
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
