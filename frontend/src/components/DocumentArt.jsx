
import { BookOpen, ShieldCheck } from 'lucide-react'

export function BrandMark() {
  return <>
    <img className="brand-symbol brand-symbol-light" src="/brand/docvertex-ai-light.svg" width="40" height="40" alt="" />
    <img className="brand-symbol brand-symbol-dark" src="/brand/docvertex-ai-dark.svg" width="40" height="40" alt="" />
  </>
}

export function DocumentArt({ secure = false }) {
  return <div className="auth-art" aria-hidden="true">
    <svg viewBox="0 0 400 300" fill="none">
      <path d="M12 150h376M200 11v278M53 36l293 228M53 264 346 36" stroke="#2b545c" strokeDasharray="3 7" />
      <rect x="128" y="45" width="149" height="204" rx="13" transform="rotate(13 128 45)" fill="#13363e" stroke="#38716d" />
      <rect x="107" y="53" width="151" height="206" rx="13" transform="rotate(-9 107 53)" fill="#143a42" stroke="#38716d" />
      <rect x="119" y="38" width="153" height="212" rx="13" fill="#12303b" stroke="#75dabf" />
      <path d="M142 70h58m-58 15h104m-104 13h85m-85 59h104m-104 14h71m-71 17h104m-104 15h85m-85 15h48" stroke="#89acae" strokeWidth="3" strokeLinecap="round" />
      <rect x="136" y="116" width="120" height="27" rx="5" fill="#235749" />
      <path d="M144 130h86M273 129h25l24-24h43" stroke="#85f5ce" strokeWidth="2" strokeLinecap="round" />
      <circle cx="273" cy="129" r="4" fill="#85f5ce" />
      <rect x="315" y="73" width="50" height="40" rx="8" fill="#235749" stroke="#50ac94" />
      <path d="M329 87h21m-21 9h15" stroke="#b9ffe7" strokeWidth="2" strokeLinecap="round" />
    </svg>
    <div className="art-badge">{secure ? <ShieldCheck size={19} /> : <BookOpen size={19} />}{secure ? 'Private library' : 'Source linked · Page 3'}</div>
  </div>
}
