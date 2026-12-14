import { type BrowserSite, normalizeUrl, siteError } from '@shared/browser'
import { DEFAULT_SITE_ICON, type SiteIconName } from '@shared/site-icons'
import { useAtom, useSetAtom } from 'jotai'
import { Check, Pencil, X } from 'lucide-react'
import { useState } from 'react'
import {
  askConfirm,
  btnDanger,
  btnPrimary,
  field,
  iconBtn,
  ListRow,
  listBox,
  SectionTitle,
  useToast,
} from '../../components/ui'
import { browserSitesAtom, browserTabsAtom } from '../../store/browser'
import { MediaPermissions } from './MediaPermissions'
import { SiteGlyph, SiteIconPicker } from './SiteIconPicker'

/** Impostazioni → Browser: siti fissati e pulizia di cookie e cache. */
export function BrowserSettings() {
  const [sites, setSites] = useAtom(browserSitesAtom)
  const setTabs = useSetAtom(browserTabsAtom)
  const [editing, setEditing] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [icon, setIcon] = useState<SiteIconName>(DEFAULT_SITE_ICON)
  const toast = useToast()

  const add = async () => {
    const clean = normalizeUrl(url)
    if (!clean) return toast('error', 'Indirizzo non valido: usa un sito http o https.')
    await save({
      id: crypto.randomUUID(),
      name,
      url: clean,
      icon,
      createdAt: '',
      updatedAt: '',
    })
    setName('')
    setUrl('')
    setIcon(DEFAULT_SITE_ICON)
  }

  const save = async (site: BrowserSite) => {
    const error = siteError(site)
    if (error) return toast('error', error)
    try {
      const saved = await window.desktop.browser.saveSite(site)
      setSites((all) =>
        all.some((s) => s.id === saved.id)
          ? all.map((s) => (s.id === saved.id ? saved : s))
          : [saved, ...all],
      )
      setEditing(null)
    } catch (e) {
      toast('error', e instanceof Error ? e.message : String(e))
    }
  }

  const remove = async (site: BrowserSite) => {
    const ok = await askConfirm({
      title: 'Togli il sito',
      text: `«${site.name}» sparisce dalla sidebar e la sua scheda si chiude. Cookie e accessi restano.`,
      confirmLabel: 'Togli',
      danger: true,
    })
    if (!ok) return
    await window.desktop.browser.removeSite(site.id)
    setSites((all) => all.filter((s) => s.id !== site.id))
    setTabs((all) => all.filter((t) => t.siteId !== site.id))
  }

  const clearData = async () => {
    const ok = await askConfirm({
      title: 'Svuota i dati del browser',
      text: 'Cancella cookie, cache e dati salvati dai siti del browser interno: dovrai rifare l’accesso. I dati di Dev Hub non si toccano. Non si può annullare.',
      confirmLabel: 'Svuota',
      danger: true,
    })
    if (!ok) return
    await window.desktop.browser.clearData()
    toast('success', 'Cookie e cache del browser cancellati.')
  }

  const startEdit = (s: BrowserSite) => {
    setEditing(s.id)
    setName(s.name)
    setUrl(s.url)
    setIcon(s.icon)
  }

  return (
    <section className="space-y-3" aria-label="Browser">
      <SectionTitle>Browser</SectionTitle>
      <p className="text-slate-400 text-sm">
        I siti fissati compaiono nella sidebar come sezioni. Cookie e cache sono salvati a parte rispetto ai
        dati dell’app, così non devi rifare l’accesso a ogni avvio.
      </p>
      {sites.length > 0 && (
        <ul className={listBox} aria-label="Siti fissati">
          {sites.map((s) =>
            editing === s.id ? (
              <li key={s.id} className="space-y-2 p-2">
                <div className="flex items-center gap-2">
                  <input
                    className={field}
                    aria-label="Nome"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <input
                    className={field}
                    aria-label="Indirizzo"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                  />
                  <button
                    type="button"
                    className={iconBtn}
                    aria-label="Salva"
                    onClick={() =>
                      void save({
                        ...s,
                        name,
                        url: normalizeUrl(url) ?? url,
                        icon,
                      })
                    }
                  >
                    <Check size={14} />
                  </button>
                  <button
                    type="button"
                    className={iconBtn}
                    aria-label="Annulla"
                    onClick={() => setEditing(null)}
                  >
                    <X size={14} />
                  </button>
                </div>
                <SiteIconPicker value={icon} onChange={setIcon} />
              </li>
            ) : (
              <ListRow
                key={s.id}
                leading={<SiteGlyph icon={s.icon} />}
                title={s.name}
                subtitle={s.url}
                actions={
                  <button
                    type="button"
                    className={iconBtn}
                    aria-label={`Modifica ${s.name}`}
                    onClick={() => startEdit(s)}
                  >
                    <Pencil size={14} />
                  </button>
                }
                onDelete={() => void remove(s)}
                deleteLabel={`Togli ${s.name}`}
              />
            ),
          )}
        </ul>
      )}
      {editing === null && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input
              className={field}
              aria-label="Nome del sito"
              placeholder="Nome (facoltativo)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <input
              className={field}
              aria-label="Indirizzo del sito"
              placeholder="es. github.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <button type="button" className={btnPrimary} disabled={!url.trim()} onClick={() => void add()}>
              Fissa
            </button>
          </div>
          <SiteIconPicker value={icon} onChange={setIcon} />
        </div>
      )}
      <MediaPermissions />
      <button type="button" className={btnDanger} onClick={() => void clearData()}>
        Svuota cookie e cache del browser
      </button>
    </section>
  )
}
