// Tipi mancanti per il formato ZIP cifrato (la libreria non ne ha).
declare module 'archiver-zip-encryptable' {
  const zipEncryptable: new (...args: unknown[]) => unknown
  export default zipEncryptable
}
