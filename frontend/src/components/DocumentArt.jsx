import { BookOpen, ShieldCheck, Sparkles, ScanText } from 'lucide-react'

export function BrandMark() {
  return <svg viewBox="0 0 44 44" aria-hidden="true"><path fill="#23e8b5" d="M1 10 18 17V42L1 34ZM6 2 23 9V15L6 8Z"/><path fill="#24bbec" d="M22 22 39 15V34L22 42Z"/><path fill="currentColor" d="M33 0Q34 9 43 10Q34 11 33 20Q32 11 23 10Q32 9 33 0"/></svg>
}

export function DocumentArt({ secure = false }) {
  return <div className="scene" aria-hidden="true">
    <svg className="world" viewBox="0 0 620 510" aria-hidden="true">
    <defs>
    <linearGradient id="g" x2="1" y2="1"><stop stopColor="#62ffe0"/><stop offset=".55" stopColor="#1ecab9"/><stop offset="1" stopColor="#168aff"/></linearGradient>
    <linearGradient id="paper" x2=".8" y2="1"><stop stopColor="#175062"/><stop offset=".5" stopColor="#0b283f"/><stop offset="1" stopColor="#0b1936"/></linearGradient>
    <linearGradient id="beam"><stop stopColor="#09ffd6" stopOpacity="0"/><stop offset=".5" stopColor="#94ffff"/><stop offset="1" stopColor="#09ffd6" stopOpacity="0"/></linearGradient>
    <clipPath id="frame"><rect x="22" y="71" width="226" height="114" rx="9"/></clipPath>
    <rect id="sheet" width="270" height="347" rx="19" stroke="url(#g)" strokeWidth="1.6"/>
    </defs>
    {Array.from({length: 85}, (_, i) => <circle key={i} cx={i*173%610} cy={i*i*39%490} r={i%4===0 ? 1.7 : .8} fill="currentColor" opacity={(i%8+1)/10} />)}
    <g transform="rotate(-23 310 262)" stroke="url(#g)" fill="none"><ellipse cx="310" cy="262" rx="309" ry="135" opacity=".4"/><ellipse cx="310" cy="262" rx="283" ry="164" strokeDasharray="3 8" opacity=".5"/><circle cx="51" cy="188" r="5" fill="#51ffdc" className="glow"/><circle cx="598" cy="311" r="4" fill="#56dfff" className="glow"/></g>
    <g transform="translate(179 63) rotate(-9 135 173)">
    <use href="#sheet" transform="translate(50 17) rotate(16 135 173)" fill="#086cad" opacity=".35"/>
    <use href="#sheet" transform="translate(26 9) rotate(8 135 173)" fill="#0b485c" opacity=".76"/>
    <use href="#sheet" fill="url(#paper)"/>
    <text x="22" y="42" fill="white" fontSize="21" fontWeight="600">The water cycle</text>
    <path stroke="#81b1bd" strokeWidth="4" d="M23 54h105"/>
    <g clipPath="url(#frame)"><path fill="url(#g)" d="M22 71H248V185H22Z"/><circle cx="187" cy="105" r="21" fill="#c6fff5"/>
    <path fill="#129aa2" d="M12 150 60 103 90 128 137 89 195 138 230 109 255 136V190H12"/>
    <path fill="#06617c" d="M10 124 49 138 96 99 161 150 210 125 260 143V188H10"/>
    <path fill="#073555" d="M15 131 99 155 150 151 258 118V190H15"/>
    <path fill="#51e8dd" d="M143 151Q80 157 131 162T84 186H175Q206 166 143 161T159 150"/></g>
    <path stroke="#78adbd" strokeWidth="5" strokeLinecap="round" d="M26 207h213M26 220h156M26 284h205M26 297h182M26 310h126"/>
    <rect x="21" y="235" width="226" height="33" rx="5" fill="#13e7bd" opacity=".22"/><text x="30" y="257" fill="#78ffdf" fontSize="16">Water flows over land ...</text>
    <g className="scan"><path stroke="url(#beam)" strokeWidth="4" className="glow" d="M-36 180H310"/></g></g>
    <path d="M382 303H496V365" stroke="#30e4c3" fill="none" strokeDasharray="4 4" className="trace"/><circle cx="382" cy="303" r="5" fill="#63ffe5" className="glow"/>
    </svg>
    <div className="chip">{secure ? <><ShieldCheck /> Private</> : <><ScanText /> OCR ✓</>}</div>
    {secure ? <ShieldCheck className="seal" strokeWidth={1} fill="#09384c" color="#63ffde" /> :
      <div className="answer"><strong><Sparkles /> Surface runoff</strong>
        Water flows over land into streams and rivers.
        <span><BookOpen /> The water cycle.pdf · Page 2</span>
      </div>}
  </div>
}
