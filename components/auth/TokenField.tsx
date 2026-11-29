export default function TokenField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor="token" className="field-label">Fine-grained access token</label>
      <input
        id="token"
        type="password"
        autoComplete="off"
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="github_pat_…"
        className="field-input mt-1.5 font-mono"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
      />
      <p className="text-xs text-white/35 mt-1.5">
        Only for your data repository, with Contents: read and write. It is encrypted with your password before it is stored on this device.
      </p>
    </div>
  )
}
