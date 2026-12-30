import {
  isTextFileName,
  isVirtualAdapter,
  preferredAddress,
  REMOTE_DEFAULT_PORT,
  type RemoteFile,
  type RemoteState,
} from '@shared/remote'
import { Copy, FolderOpen, Play, Plus, Square, TriangleAlert } from 'lucide-react'
import QRCode from 'qrcode'
import { useCallback, useEffect, useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  iconBtn,
  ListRow,
  listBox,
  SectionTitle,
  useToast,
} from '../../components/ui'

const formatSize = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Avvia/ferma il server sulla rete locale, mostra il QR di accesso e la cartella di scambio. */
export function RemoteTool() {
  const [state, setState] = useState<RemoteState | null>(null)
  const [files, setFiles] = useState<RemoteFile[]>([])
  const [address, setAddress] = useState('')
  const [port, setPort] = useState(REMOTE_DEFAULT_PORT)
  const [requireToken, setRequireToken] = useState(true)
  const [qr, setQr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const refresh = useCallback(async () => {
    const [s, f] = await Promise.all([window.desktop.remote.state(), window.desktop.remote.files()])
    setState(s)
    setFiles(f)
    setAddress((a) => a || preferredAddress(s.addresses)?.address || '')
  }, [])

  useEffect(() => {
    void refresh().catch((e: unknown) => toast('error', errorText(e)))
    return window.desktop.onRemoteChanged(() => void refresh())
  }, [refresh, toast])

  useEffect(() => {
    if (!state?.url) return setQr(null)
    void QRCode.toDataURL(state.url, { width: 320, margin: 2 }).then(setQr)
  }, [state?.url])

  const run = async (action: () => Promise<RemoteState>) => {
    setBusy(true)
    try {
      setState(await action())
    } catch (e) {
      toast('error', errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const revoke = async (ip: string) => {
    const ok = await askConfirm({
      title: 'Scollegare il dispositivo?',
      text: `${ip} perde l'accesso subito. Viene creato un nuovo QR code: anche gli altri dispositivi dovranno inquadrarlo di nuovo.`,
      confirmLabel: 'Scollega',
      danger: true,
    })
    if (ok) await run(() => window.desktop.remote.revoke(ip))
  }

  const removeFile = async (name: string) => {
    if (
      !(await askConfirm({
        title: 'Eliminare il file?',
        text: name,
        danger: true,
      }))
    )
      return
    setFiles(await window.desktop.remote.removeFile(name))
  }

  const copyText = async (name: string) => {
    try {
      await navigator.clipboard.writeText(await window.desktop.remote.readText(name))
      toast('success', 'Testo copiato negli appunti.')
    } catch (e) {
      toast('error', errorText(e))
    }
  }

  if (!state) return null
  const tokenOn = state.running ? state.requireToken : requireToken
  return (
    <div className="min-h-0 w-full flex-1 space-y-5 overflow-y-auto">
      <p
        className={`flex items-start gap-2 border p-3 text-sm ${
          tokenOn
            ? 'border-amber-800 bg-amber-950/30 text-amber-200'
            : 'border-red-700 bg-red-950/40 text-red-200'
        }`}
      >
        <TriangleAlert size={16} className="mt-0.5 shrink-0" />
        {tokenOn ? (
          <span>
            Il traffico sulla rete locale non è cifrato (HTTP): usalo solo su reti di cui ti fidi. Chi ha il
            QR code può leggere e modificare task, note, documenti, calendario, allarmi ed email. Fermando il
            server il codice non vale più.
          </span>
        ) : (
          <span>
            Senza codice di accesso chiunque sulla stessa rete che conosce l'indirizzo può leggere e
            modificare task, note, documenti, calendario, allarmi ed email. Usa questa opzione solo su reti
            private e fidate.
          </span>
        )}
      </p>

      {!state.running ? (
        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-1 text-slate-300 text-sm">
            <span className="block">Rete</span>
            <select className={field} value={address} onChange={(e) => setAddress(e.target.value)}>
              {state.addresses.map((a) => (
                <option key={a.address} value={a.address}>
                  {a.name} · {a.address}
                  {isVirtualAdapter(a.name) ? ' (virtuale)' : ''}
                </option>
              ))}
            </select>
            {isVirtualAdapter(state.addresses.find((a) => a.address === address)?.name ?? '') && (
              <span className="block text-amber-200 text-xs">
                Adattatore virtuale: il telefono di solito non lo raggiunge. Scegli la rete Wi-Fi o Ethernet.
              </span>
            )}
          </label>
          <label className="w-32 space-y-1 text-slate-300 text-sm">
            <span className="block">Porta</span>
            <input
              className={field}
              type="number"
              min={1024}
              max={65535}
              value={port}
              onChange={(e) => setPort(Number(e.target.value))}
            />
          </label>
          <label className="flex items-center gap-2 pb-2 text-slate-300 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-[var(--accent)]"
              checked={requireToken}
              onChange={(e) => setRequireToken(e.target.checked)}
            />
            Richiedi il codice di accesso
          </label>
          <button
            type="button"
            className={btnPrimary}
            disabled={busy || !address}
            onClick={() => void run(() => window.desktop.remote.start({ address, port, requireToken }))}
          >
            <Play size={14} /> Avvia
          </button>
          {state.addresses.length === 0 && (
            <p className="text-red-300 text-sm">Nessuna rete locale trovata.</p>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap gap-5">
          {qr && <img src={qr} alt="QR code per collegare il dispositivo" className="h-64 w-64 bg-white" />}
          <div className="min-w-0 flex-1 space-y-3 text-sm">
            <p className="text-slate-300">
              Indirizzo del server:{' '}
              <b className="font-mono text-slate-100">
                {state.address}:{state.port}
              </b>
            </p>
            <p className="text-slate-300">
              Inquadra il QR code con la fotocamera del dispositivo connesso alla stessa rete. La prima volta
              il sistema può chiedere il permesso del firewall.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className={btnSecondary}
                onClick={() => {
                  if (state.url) void navigator.clipboard.writeText(state.url)
                  toast('success', 'Indirizzo copiato.')
                }}
              >
                <Copy size={14} /> Copia indirizzo
              </button>
              <button
                type="button"
                className={btnSecondary}
                disabled={busy}
                onClick={() => void run(() => window.desktop.remote.stop())}
              >
                <Square size={14} /> Ferma
              </button>
            </div>
            <SectionTitle>Dispositivi collegati</SectionTitle>
            {state.clients.length === 0 ? (
              <p className="text-slate-500">Nessuno, per ora.</p>
            ) : (
              <ul className={listBox}>
                {state.clients.map((c) => (
                  <ListRow
                    key={c.ip}
                    title={c.ip}
                    subtitle={`Ultimo accesso ${new Date(c.lastSeen).toLocaleTimeString('it-IT')}`}
                    onDelete={state.requireToken ? () => void revoke(c.ip) : undefined}
                    deleteLabel="Scollega il dispositivo"
                  />
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <SectionTitle>Cartella di scambio</SectionTitle>
          <div className="flex gap-2">
            <button
              type="button"
              className={btnSecondary}
              onClick={() => void window.desktop.remote.addFiles().then(setFiles)}
            >
              <Plus size={14} /> Aggiungi file
            </button>
            <button type="button" className={iconBtn} onClick={() => void window.desktop.remote.openFolder()}>
              <FolderOpen size={16} aria-label="Apri la cartella" />
            </button>
          </div>
        </div>
        <p className="text-slate-500 text-xs">
          I file inviati dal dispositivo arrivano qui; quelli aggiunti dal PC si possono scaricare dal
          dispositivo.
        </p>
        {files.length === 0 ? (
          <Empty>Nessun file.</Empty>
        ) : (
          <ul className={listBox}>
            {files.map((f) => (
              <ListRow
                key={f.name}
                title={f.name}
                subtitle={`${formatSize(f.size)} · ${new Date(f.modifiedAt).toLocaleString('it-IT')}`}
                actions={
                  isTextFileName(f.name) ? (
                    <button
                      type="button"
                      className={iconBtn}
                      title="Copia il testo negli appunti"
                      aria-label={`Copia il testo di ${f.name}`}
                      onClick={() => void copyText(f.name)}
                    >
                      <Copy size={15} />
                    </button>
                  ) : undefined
                }
                onDelete={() => void removeFile(f.name)}
                deleteLabel="Elimina il file"
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
