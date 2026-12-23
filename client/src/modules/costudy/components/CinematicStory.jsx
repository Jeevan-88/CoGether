import React, { useCallback, useEffect, useRef, useState } from 'react';
import './CinematicStory.css';

/* CinematicStory — LIFEQUEST: full-screen stickman movie.
   Black monochrome, white stickman, grey city. No emojis, minimal text,
   animation first: the hero walks in place at centre while sun / clouds /
   hills / village-to-city / road dashes / foreground parallax past.
   WHY before HOW in every chapter: bubble[0] is the why (parents'
   sacrifice, dream, fear, purpose, family pride), bubble[1] is the how
   (study / code / career step). Kid/teen speak a Telugu/Hindi mix,
   college/adult speak English. Wallet flips Rs.0 -> Rs.100 at the mom
   scene (chapter 10). Transform + opacity animation only, no assets.
   Props: age ('kid'|'teen'|'college'|'adult'), onDone() */

const DURATION = 3600;
const MOM_INDEX = 9; // scene where mom gives the Rs.100 — wallet flips here

const SCENES = [
  { id: 'morning', chapter: 'Morning', place: 'village', prop: 'morning',
    captionY: 'Amma kosam. Pedda kala.', captionB: 'For Mom. A big dream.',
    bubbles: [
      { who: 'You', side: 'left', y: 'Amma kashtam... marchiponu.', b: "I won't forget Mom's struggle." },
      { who: 'You', side: 'left2', y: 'School ki vellali. Daily.', b: 'School. Every single day.' },
    ] },
  { id: 'fees', chapter: 'Fees', place: 'village', prop: 'fees',
    captionY: 'Vallu anni icharu.', captionB: 'They gave everything.',
    bubbles: [
      { whoY: 'Amma', whoB: 'Mom', side: 'right', y: 'Maa kashtam, nee chaduvu.', b: 'Our struggle. Your education.' },
      { whoY: 'Nanna', whoB: 'Dad', side: 'right2', y: 'Nuvvu chaduvuko. Bas.', b: "You just study. That's all." },
    ] },
  { id: 'bed', chapter: 'Dream', place: 'night', prop: 'bed',
    captionY: 'Chinna bed. Pedda kala.', captionB: 'Small bed. Big dream.',
    bubbles: [
      { who: 'You', side: 'left', y: 'Amma ki pedda illu kavali.', b: 'Mom deserves a big house.' },
      { who: 'You', side: 'left2', y: 'Kala nijam cheyyali. Kaise?', b: 'How do I make it real?' },
    ] },
  { id: 'search', chapter: 'Search', place: 'village', prop: 'search',
    captionY: 'Jawab kavali.', captionB: 'I need an answer.',
    bubbles: [
      { who: 'You', side: 'left', y: 'Dar lagta hai... fail avuthana?', b: "I'm scared of failing." },
      { who: 'You', side: 'left2', y: 'Jawab search chestha.', b: 'So I searched for answers.' },
    ] },
  { id: 'code', chapter: 'First Code', place: 'school', prop: 'computer',
    captionY: 'Modati step.', captionB: 'The first step.',
    bubbles: [
      { who: 'You', side: 'left', y: 'Naaku kuda oka chance kavali.', b: 'I deserve one chance too.' },
      { who: 'You', side: 'left2', y: 'Hello world! Nene chesanu!', b: 'Hello world. I built this.' },
    ] },
  { id: 'bug', chapter: 'Struggle', place: 'night', prop: 'bug',
    captionY: 'Aagakudadu.', captionB: 'I must not stop.',
    bubbles: [
      { who: 'You', side: 'left', y: 'Amma nammakam... odulukonu.', b: "Mom believed in me. I won't quit." },
      { who: 'You', side: 'left2', y: 'Error ni malli chustha.', b: 'Check the error. Again.' },
    ] },
  { id: 'friend', chapter: 'Doubt', place: 'school', prop: 'friend',
    captionY: 'Bhayam undi. Ayina...', captionB: 'Afraid. Still...',
    bubbles: [
      { who: 'Friend', side: 'right', y: 'Neeku avuthunda ra? Dar hai.', b: "Can you really? I'm not sure." },
      { who: 'You', side: 'left', y: 'Try chestha. Daily okka step.', b: "I'll try. One step daily." },
    ] },
  { id: 'teacher', chapter: 'Teacher', place: 'school', prop: 'teacher',
    captionY: 'Oka maata chaalu.', captionB: 'One line was enough.',
    bubbles: [
      { who: 'Teacher', side: 'right', y: 'Nee kala, nee family garvam.', b: "Your dream is your family's pride." },
      { who: 'Teacher', side: 'right2', y: 'Daily okka step. Aagaku.', b: "One step daily. Don't stop." },
    ] },
  { id: 'win', chapter: 'Small Win', place: 'school', prop: 'win',
    captionY: 'Nammakam vachindi.', captionB: 'Belief arrived.',
    bubbles: [
      { who: 'You', side: 'left', y: 'Nenu kuda cheyyagalanu!', b: 'I can do this too!' },
      { who: 'Friend', side: 'right', y: 'Ra, malli cheyyi! Sikha de!', b: 'Do it again. Show me how!' },
    ] },
  { id: 'mom', chapter: 'Wallet', place: 'village', prop: 'mom',
    captionY: 'Amma ichina nammakam.', captionB: "Mom's trust, in my hand.",
    bubbles: [
      { whoY: 'Amma', whoB: 'Mom', side: 'right', y: 'Idi dabbu kaadu ra. Nammakam.', b: "This isn't money. It's trust." },
      { who: 'You', side: 'left', y: 'Jagratha ga vadutha, Amma.', b: "I'll use it wisely, Mom." },
    ] },
  { id: 'college', chapter: 'College', place: 'college', prop: 'college',
    captionY: 'Intlo vallu wait chestunnaru.', captionB: 'Home is waiting for me.',
    bubbles: [
      { who: 'You', side: 'left', y: 'Amma kannillu... garvam kuda.', b: "Mom's tears. And her pride." },
      { who: 'You', side: 'left2', y: 'College lo prove chestha.', b: "I'll prove it in college." },
    ] },
  { id: 'doors', chapter: 'Doors', place: 'college', prop: 'doors',
    captionY: 'Naadi oka door.', captionB: 'One door is mine.',
    bubbles: [
      { who: 'You', side: 'left', y: 'Family kosam right door.', b: 'For my family, the right door.' },
      { who: 'You', side: 'left2', y: 'CSE. Ee door naadi.', b: 'CSE. This door is mine.' },
    ] },
  { id: 'fork', chapter: 'Job or Startup', place: 'city', prop: 'fork',
    captionY: 'Rendu kala le.', captionB: 'Two dreams.',
    bubbles: [
      { who: 'You', side: 'left', y: 'Job security, startup kala.', b: 'Safety, or my dream?' },
      { who: 'You', side: 'left2', y: 'Mundu skills. Tarvatha decision.', b: 'Skills first. Then decide.' },
    ] },
  { id: 'grind', chapter: 'The Grind', place: 'citynight', prop: 'grind',
    captionY: 'City rathri. Kala meluke.', captionB: 'City night. Dream awake.',
    bubbles: [
      { who: 'You', side: 'left', y: 'Intlo vallu nammaru nannu.', b: 'My family believed in me.' },
      { who: 'You', side: 'left2', y: 'Shortcut nahi. Daily code.', b: 'No shortcut. Code daily.' },
    ] },
  { id: 'success', chapter: 'First Success', place: 'office', prop: 'success',
    captionY: 'Modati success. Amma kosam.', captionB: 'First success. For Mom.',
    bubbles: [
      { who: 'You', side: 'left', y: 'Ee roju kosame anni kashtalu.', b: 'Every struggle was for this day.' },
      { who: 'You', side: 'left2', y: 'Amma ki call cheyyali, ippude!', b: 'Call Mom. Right now!' },
    ] },
  { id: 'proud', chapter: 'Proud', place: 'future', prop: 'proud',
    captionY: 'Kala nijam ayyindi.', captionB: 'The dream is real.',
    bubbles: [
      { whoY: 'Amma', whoB: 'Mom', side: 'right', y: 'Chaala proud ra, beta.', b: 'So proud of you.' },
      { who: 'You', side: 'left', y: 'Ippudu nenu chusukunta meeku.', b: "Now I'll take care of you." },
    ] },
];

/* ---------- stick figures (drawn lines only) ---------- */

function StickG({ x = 0, y = 0, s = 1, flip = false, variant = 'hero', stage = 'bag', pose = 'stand' }) {
  const walk = pose === 'walk';
  return (
    <g className="cine-stick" transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      {variant === 'mom' && <path className="cine-saree" d="M0 8 L-17 58 L17 58 Z" />}
      <circle cx="0" cy="-10" r="12" className="cine-head" />
      {variant === 'mom' && <circle cx="-11" cy="-19" r="5" className="cine-bun" />}
      {(variant === 'friend' || stage === 'cap') && variant !== 'mom' && (
        <path className="cine-cap" d="M-12 -15 Q0 -27 12 -15 L20 -13" />
      )}
      <circle cx="-4" cy="-12" r="1.5" className="cine-eye" />
      <circle cx="4" cy="-12" r="1.5" className="cine-eye" />
      <path d="M-4 -5 Q0 -1 4 -5" />
      {variant === 'dad' && <path d="M-6 -6 Q0 -3 6 -6" />}
      {(variant === 'teacher' || stage === 'tie') && (
        <g className="cine-glasses">
          <circle cx="-4.5" cy="-11" r="4.6" /><circle cx="4.5" cy="-11" r="4.6" />
          <path d="M-0.2 -11 L0.2 -11" />
        </g>
      )}
      <path d="M0 2 L0 34" />
      {walk ? (
        <>
          <path className="cine-arm cine-arm--a" d="M0 12 L-14 28" />
          <path className="cine-arm cine-arm--b" d="M0 12 L14 28" />
          <path className="cine-leg cine-leg--a" d="M0 34 L-12 58" />
          <path className="cine-leg cine-leg--b" d="M0 34 L12 58" />
        </>
      ) : pose === 'wave' ? (
        <>
          <path d="M0 12 L-14 26" />
          <path className="cine-wave-arm" d="M0 12 L16 -6" />
          <path d="M0 34 L-10 58 M0 34 L10 58" />
        </>
      ) : pose === 'hold' ? (
        <>
          <path d="M0 12 L16 22 M0 12 L-13 24" />
          <path d="M0 34 L-10 58 M0 34 L10 58" />
        </>
      ) : pose === 'shrug' ? (
        <>
          <path d="M0 12 L-17 4 M0 12 L17 4" />
          <path d="M0 34 L-10 58 M0 34 L10 58" />
        </>
      ) : (
        <>
          <path d="M0 12 L-14 27 M0 12 L14 27" />
          <path d="M0 34 L-10 58 M0 34 L10 58" />
        </>
      )}
      {stage === 'bag' && variant === 'hero' && (
        <rect x="-21" y="7" width="13" height="20" rx="5" className="cine-bag" />
      )}
      {stage === 'tie' && variant === 'hero' && (
        <path className="cine-tie" d="M0 5 L-3.5 12 L0 26 L3.5 12 Z" />
      )}
      {variant === 'teacher' && <path d="M14 27 L30 8" className="cine-pointer" />}
    </g>
  );
}

function Heart({ x, y, s = 1 }) {
  return (
    <path
      className="cine-heart"
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0 10 C-16 -6 -34 4 -22 18 C-14 27 -4 31 0 38 C4 31 14 27 22 18 C34 4 16 -6 0 10 Z"
    />
  );
}

function Star({ x, y, s = 1 }) {
  return (
    <path
      className="cine-star"
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0 -16 L4 -5 L16 -5 L6 3 L10 15 L0 7 L-10 15 L-6 3 L-16 -5 L-4 -5 Z"
    />
  );
}

/* ---------- per-scene props (right of the walking hero) ---------- */

function Prop({ kind }) {
  return (
    <svg className="cine-prop-svg" viewBox="0 0 520 360" aria-hidden="true">
      {kind === 'morning' && (
        <>
          <path d="M300 330 L300 205 L385 140 L470 205 L470 330" />
          <path d="M350 330 L350 262 L408 262 L408 330 M385 262 L385 330" />
          <rect x="318" y="222" width="34" height="34" rx="4" className="cine-window" />
          <path d="M120 330 L120 258 M120 282 Q92 258 76 268 M120 272 Q148 246 166 258" />
          <circle cx="120" cy="222" r="46" className="cine-tree-top" />
          <path className="cine-bird" d="M180 96 q10 -10 20 0 q10 -10 20 0 M250 70 q8 -8 16 0 q8 -8 16 0" />
        </>
      )}
      {kind === 'fees' && (
        <>
          <path d="M250 330 L250 200 L350 128 L450 200 L450 330" />
          <path d="M322 330 L322 258 L382 258 L382 330" />
          <StickG x={392} y={248} s={1.18} variant="dad" pose="wave" />
          <StickG x={300} y={254} s={1.1} variant="mom" pose="hold" />
          <g className="cine-envelope">
            <rect x="322" y="262" width="46" height="30" rx="4" />
            <path d="M322 266 L345 284 L368 266" />
            <text x="345" y="259" className="cine-svg-text">fees</text>
          </g>
          <Heart x={348} y={168} s={0.9} />
        </>
      )}
      {kind === 'bed' && (
        <>
          <rect x="330" y="58" width="118" height="118" rx="8" className="cine-window" />
          <path d="M389 58 L389 176 M330 117 L448 117" />
          <path className="cine-moon" d="M420 84 a26 26 0 1 0 14 44 a20 20 0 1 1 -14 -44 Z" />
          <path d="M96 322 L452 322 L452 282 L96 282 Z M96 282 L96 228 L158 228 L158 282" />
          <rect x="108" y="256" width="74" height="26" rx="12" className="cine-pillow" />
          <g transform="translate(196 264)">
            <circle r="13" className="cine-head" />
            <path d="M-8 -3 q4 3 8 0 M3 -3 q4 3 8 0" />
          </g>
          <path d="M210 272 L392 280 M292 278 L338 308" />
          <text x="300" y="212" className="cine-zzz">z z Z</text>
          <g className="cine-thought">
            <circle cx="238" cy="112" r="58" />
            <circle cx="176" cy="164" r="17" />
            <circle cx="150" cy="198" r="9" />
            <path d="M206 148 L206 96 L238 72 L270 96 L270 148 M228 148 L228 118 L248 118 L248 148" />
          </g>
        </>
      )}
      {kind === 'search' && (
        <>
          <g className="cine-searchbar">
            <rect x="66" y="96" width="420" height="72" rx="36" />
            <circle cx="118" cy="128" r="15" />
            <path d="M129 140 L148 159" />
            <text x="168" y="140" className="cine-search-text">how to become successful</text>
            <path className="cine-caret" d="M452 116 L452 148" />
          </g>
          <Star x={130} y={238} />
          <Star x={420} y={252} s={0.75} />
          <path className="cine-spark" d="M268 222 l4 14 14 4 -14 4 -4 14 -4 -14 -14 -4 14 -4 Z" />
        </>
      )}
      {kind === 'computer' && (
        <>
          <path d="M210 302 L478 302 M238 302 L238 332 M450 302 L450 332" />
          <rect x="268" y="128" width="178" height="124" rx="10" className="cine-screen" />
          <path d="M357 252 L357 302 M318 302 L396 302" />
          <text x="357" y="178" className="cine-code">&lt;html&gt;</text>
          <text x="357" y="216" className="cine-code">hello world</text>
          <path className="cine-check" d="M330 236 l16 16 l34 -36" />
          <Star x={472} y={104} s={0.9} />
          <Star x={238} y={92} s={0.65} />
        </>
      )}
      {kind === 'bug' && (
        <>
          <rect x="232" y="104" width="220" height="152" rx="10" className="cine-screen cine-screen--err" />
          <path d="M342 256 L342 302 M300 302 L384 302 M196 302 L488 302" />
          <path className="cine-xmark" d="M306 140 L378 212 M378 140 L306 212" />
          <text x="342" y="242" className="cine-code cine-code--err">error: line 42</text>
          <path className="cine-sweat" d="M212 150 q12 20 0 30 q-12 -10 0 -30 Z M478 128 q12 20 0 30 q-12 -10 0 -30 Z" />
          <path className="cine-clock" d="M120 96 a34 34 0 1 1 -0.1 0 M120 74 L120 96 L138 108" />
        </>
      )}
      {kind === 'friend' && (
        <>
          <path d="M330 330 L330 212 L424 146 L518 212 L518 330" />
          <rect x="386" y="252" width="52" height="78" rx="26" className="cine-door-shape" />
          <StickG x={300} y={252} s={1.22} variant="friend" pose="shrug" flip />
          <path className="cine-qmark" d="M300 150 q-16 -26 6 -34 q24 -8 24 14 q0 16 -20 22 l0 14" />
          <circle cx="310" cy="178" r="3" className="cine-eye" />
        </>
      )}
      {kind === 'teacher' && (
        <>
          <rect x="196" y="74" width="292" height="168" rx="8" className="cine-board" />
          <path d="M228 124 L392 124 M228 158 L440 158 M228 192 L356 192" className="cine-chalk" />
          <path className="cine-chalk" d="M404 196 q22 -34 44 -8 M448 188 l-2 -16 M448 188 l-16 4" />
          <StickG x={452} y={256} s={1.2} variant="teacher" pose="hold" flip />
          <path d="M196 242 L488 242" />
        </>
      )}
      {kind === 'win' && (
        <>
          <rect x="216" y="110" width="196" height="140" rx="10" className="cine-screen" />
          <path d="M314 250 L314 300 M272 300 L356 300 M180 300 L448 300" />
          <path className="cine-check cine-check--big" d="M262 182 l34 34 l72 -78" />
          <Star x={452} y={96} />
          <Star x={196} y={82} s={0.7} />
          <StickG x={462} y={254} s={1.15} variant="friend" pose="wave" flip />
        </>
      )}
      {kind === 'mom' && (
        <>
          <path d="M268 330 L268 206 L368 136 L468 206 L468 330" />
          <path d="M340 330 L340 262 L398 262 L398 330" />
          <StickG x={318} y={250} s={1.22} variant="mom" pose="hold" />
          <g className="cine-coin">
            <circle cx="392" cy="252" r="30" />
            <text x="392" y="246" className="cine-coin-text">₹</text>
            <text x="392" y="272" className="cine-coin-num">100</text>
          </g>
          <Heart x={368} y={150} s={1.05} />
          <Star x={452} y={196} s={0.6} />
        </>
      )}
      {kind === 'college' && (
        <>
          <path d="M150 330 L150 170 L370 170 L370 330" className="cine-gate" />
          <path d="M118 170 Q260 84 402 170" />
          <path d="M196 330 L196 214 Q260 168 324 214 L324 330" className="cine-gate-arch" />
          <text x="260" y="158" className="cine-svg-text cine-svg-text--big">COLLEGE</text>
          <path d="M260 84 L260 44 M260 44 L302 56 L260 70" className="cine-flag" />
          <path d="M420 330 L420 196 L492 196 L492 330 M438 226 h16 M462 226 h16 M438 262 h16 M462 262 h16" />
          <path d="M60 330 L60 226 L116 226 L116 330 M76 256 h16 M76 290 h16" />
        </>
      )}
      {kind === 'doors' && (
        <>
          {[
            { x: 128, label: 'CSE', open: true },
            { x: 262, label: 'ECE', open: false },
            { x: 396, label: 'MECH', open: false },
          ].map((d) => (
            <g key={d.label} className={d.open ? 'cine-career-door is-open' : 'cine-career-door'}>
              <rect x={d.x - 52} y="118" width="104" height="212" rx="52" />
              <path d={`M${d.x - 34} 330 L${d.x - 34} 150 Q${d.x} 118 ${d.x + 34} 150 L${d.x + 34} 330`} />
              <circle cx={d.x + 24} cy="232" r="5" />
              <text x={d.x} y="102" className="cine-svg-text">{d.label}</text>
              {d.open && <Star x={d.x} y={196} s={0.9} />}
            </g>
          ))}
        </>
      )}
      {kind === 'fork' && (
        <>
          <path d="M262 330 L262 176" />
          <path d="M262 196 L168 196 L140 214 L168 232 L262 232" className="cine-sign" />
          <path d="M262 248 L356 248 L384 266 L356 284 L262 284" className="cine-sign" />
          <text x="206" y="222" className="cine-svg-text">JOB</text>
          <text x="316" y="274" className="cine-svg-text">STARTUP</text>
          <path d="M66 330 L66 150 L150 150 L150 330 M84 184 h18 M114 184 h18 M84 222 h18 M114 222 h18 M84 260 h18 M114 260 h18" />
          <g className="cine-rocket">
            <path d="M428 252 Q402 176 428 108 Q454 176 428 252 Z" />
            <circle cx="428" cy="168" r="13" />
            <path d="M406 224 Q382 252 388 282 L414 258 M450 224 Q474 252 468 282 L442 258" />
            <path className="cine-flame" d="M416 262 Q428 302 440 262 Q428 278 416 262 Z" />
          </g>
        </>
      )}
      {kind === 'grind' && (
        <>
          <rect x="300" y="66" width="150" height="150" rx="8" className="cine-window" />
          <path d="M375 66 L375 216 M300 141 L450 141" />
          <path className="cine-moon" d="M416 92 a24 24 0 1 0 12 40 a18 18 0 1 1 -12 -40 Z" />
          <path d="M170 306 L480 306 M200 306 L200 332 M450 306 L450 332" />
          <rect x="252" y="196" width="118" height="84" rx="8" className="cine-screen" />
          <text x="311" y="244" className="cine-code">code();</text>
          <path d="M311 280 L311 306" />
          <path d="M420 306 L420 248 M420 248 L458 222" />
          <path className="cine-lamp-shade" d="M438 204 L484 232 L456 252 L424 226 Z" />
          <path className="cine-lamp-glow" d="M452 252 L404 306 L492 306 Z" />
          <path d="M176 306 L176 282 L224 282 L224 306 M182 282 L182 260 L218 260 L218 282" className="cine-books" />
          <path className="cine-clock" d="M128 110 a32 32 0 1 1 -0.1 0 M128 90 L128 110 L146 122" />
        </>
      )}
      {kind === 'success' && (
        <>
          <path d="M330 330 L330 116 L452 116 L452 330" />
          <path d="M352 152 h22 M386 152 h22 M420 152 h14 M352 192 h22 M386 192 h22 M352 232 h22 M386 232 h22 M352 272 h22 M386 272 h22" />
          <text x="391" y="100" className="cine-svg-text">OFFICE</text>
          <g className="cine-envelope cine-envelope--big">
            <rect x="128" y="176" width="150" height="98" rx="8" />
            <path d="M128 186 L203 242 L278 186" />
            <circle cx="203" cy="252" r="15" className="cine-seal" />
            <path className="cine-check" d="M195 252 l6 6 l11 -13" />
          </g>
          <path className="cine-confetti" d="M120 96 l14 10 M196 66 l4 16 M282 92 l-14 10 M150 140 l16 2 M300 150 l-16 4" />
          <Star x={203} y={120} s={0.8} />
        </>
      )}
      {kind === 'proud' && (
        <>
          <path d="M196 330 L196 190 L322 104 L448 190 L448 330" />
          <path d="M292 330 L292 254 L354 254 L354 330" />
          <rect x="224" y="214" width="40" height="40" rx="5" className="cine-window" />
          <rect x="382" y="214" width="40" height="40" rx="5" className="cine-window" />
          <path d="M322 104 L322 66 M322 66 L362 78 L322 92" className="cine-flag" />
          <StickG x={402} y={252} s={1.18} variant="dad" pose="wave" />
          <StickG x={322} y={258} s={1.12} variant="mom" pose="wave" />
          <Heart x={362} y={146} s={1.15} />
          <Star x={226} y={140} s={0.7} />
          <Star x={470} y={150} s={0.6} />
        </>
      )}
    </svg>
  );
}

/* ---------- parallax background layers (seamless twin segments) ---------- */

function CloudsSegment() {
  return (
    <svg className="cine-seg" viewBox="0 0 1200 220" preserveAspectRatio="none" aria-hidden="true">
      <g className="cine-cloud">
        <path d="M90 120 q6 -38 48 -36 q14 -30 48 -24 q36 -6 44 28 q34 2 30 32 q-2 22 -34 22 L118 142 q-30 -2 -28 -22 Z" />
        <path d="M520 74 q5 -30 40 -28 q12 -24 40 -19 q30 -5 36 22 q28 2 25 26 q-2 18 -28 18 L543 93 q-25 -2 -23 -19 Z" />
        <path d="M900 138 q6 -34 44 -32 q13 -27 44 -21 q33 -5 40 25 q31 2 27 29 q-2 20 -31 20 L926 159 q-28 -2 -26 -21 Z" />
      </g>
      <path className="cine-bird" d="M360 60 q9 -9 18 0 q9 -9 18 0 M720 110 q8 -8 16 0 q8 -8 16 0 M1080 56 q9 -9 18 0 q9 -9 18 0" />
    </svg>
  );
}

function HillsSegment() {
  return (
    <svg className="cine-seg" viewBox="0 0 1200 300" preserveAspectRatio="none" aria-hidden="true">
      <path className="cine-hill cine-hill--far" d="M0 300 L0 190 Q180 96 380 168 Q560 232 760 140 Q960 52 1200 150 L1200 300 Z" />
      <path className="cine-hill" d="M0 300 L0 238 Q220 160 460 222 Q700 282 920 206 Q1080 152 1200 196 L1200 300 Z" />
      <g className="cine-pine">
        <path d="M150 236 l16 -44 l16 44 M158 236 l8 -24 l8 24 M166 236 L166 252" />
        <path d="M640 248 l14 -38 l14 38 M654 248 L654 262" />
        <path d="M1010 226 l16 -44 l16 44 M1026 226 L1026 242" />
      </g>
    </svg>
  );
}

const WINDOWS = [0, 1, 2, 3];

function Buildings({ xs, tall = false }) {
  return (
    <g className="cine-buildings">
      {xs.map(([x, w, h], i) => (
        <g key={i}>
          <path d={`M${x} 300 L${x} ${300 - h} L${x + w} ${300 - h} L${x + w} 300`} />
          {WINDOWS.map((r) =>
            WINDOWS.slice(0, tall ? 3 : 2).map((c) => (
              <rect
                key={`${r}-${c}`}
                x={x + 12 + c * ((w - 24) / 2)}
                y={300 - h + 18 + r * ((h - 40) / 4)}
                width="13"
                height="17"
                rx="2"
                className={(r + c + i) % 3 === 0 ? 'cine-win is-lit' : 'cine-win'}
              />
            )),
          )}
        </g>
      ))}
    </g>
  );
}

function MidSegment({ place }) {
  const city = place === 'city' || place === 'citynight' || place === 'office';
  return (
    <svg className="cine-seg" viewBox="0 0 1200 300" preserveAspectRatio="none" aria-hidden="true">
      {(place === 'village' || place === 'night' || place === 'future') && (
        <g className="cine-village">
          {[40, 420, 800].map((x) => (
            <g key={x}>
              <path d={`M${x} 300 L${x} 212 L${x + 92} 156 L${x + 184} 212 L${x + 184} 300`} />
              <path d={`M${x + 68} 300 L${x + 68} 246 L${x + 118} 246 L${x + 118} 300`} />
              <rect x={x + 20} y="226" width="30" height="30" rx="4" className="cine-win is-lit" />
              <path d={`M${x + 138} 196 L${x + 138} 160 L${x + 162} 160 L${x + 162} 208`} />
            </g>
          ))}
          {[300, 680, 1060].map((x) => (
            <g key={x}>
              <path d={`M${x} 300 L${x} 238 M${x} 262 Q${x - 26} 240 ${x - 40} 250 M${x} 252 Q${x + 26} 228 ${x + 42} 240`} />
              <circle cx={x} cy="206" r="42" className="cine-tree-top" />
            </g>
          ))}
        </g>
      )}
      {(place === 'school' || place === 'college') && (
        <g className="cine-campus">
          {[60, 660].map((x) => (
            <g key={x}>
              <path d={`M${x} 300 L${x} 168 L${x + 420} 168 L${x + 420} 300`} />
              <path d={`M${x - 18} 168 L${x + 210} 104 L${x + 438} 168`} />
              <path d={`M${x + 210} 104 L${x + 210} 62 M${x + 210} 62 L${x + 256} 76 L${x + 210} 90`} className="cine-flag" />
              {[0, 1, 2, 3, 4].map((c) => (
                <path key={c} d={`M${x + 52 + c * 80} 300 L${x + 52 + c * 80} 196`} className="cine-column" />
              ))}
              <path d={`M${x + 168} 300 L${x + 168} 232 Q${x + 210} 204 ${x + 252} 232 L${x + 252} 300`} />
              <circle cx={x + 210} cy="146" r="17" className="cine-clockface" />
              <path d={`M${x + 210} 146 L${x + 210} 134 M${x + 210} 146 L${x + 220} 150`} />
            </g>
          ))}
        </g>
      )}
      {city && (
        <Buildings
          tall={place === 'office'}
          xs={[
            [20, 130, 210], [180, 104, 150], [316, 146, 252], [496, 108, 176],
            [636, 138, 228], [806, 102, 142], [940, 150, 262], [1116, 84, 186],
          ]}
        />
      )}
    </svg>
  );
}

function ForegroundSegment() {
  const tufts = [30, 150, 300, 470, 620, 790, 940, 1090];
  return (
    <svg className="cine-seg" viewBox="0 0 1200 240" preserveAspectRatio="none" aria-hidden="true">
      {[210, 810].map((x) => (
        <g key={x} className="cine-lamp">
          <path d={`M${x} 240 L${x} 66 Q${x} 44 ${x + 34} 44`} />
          <path d={`M${x + 22} 44 L${x + 52} 44 L${x + 46} 70 L${x + 28} 70 Z`} className="cine-lamp-head" />
          <circle cx={x + 37} cy="82" r="7" className="cine-lamp-bulb" />
          <path d={`M${x - 14} 240 L${x + 14} 240`} />
        </g>
      ))}
      {tufts.map((x) => (
        <path
          key={x}
          className="cine-grass"
          d={`M${x} 240 q-4 -30 -16 -42 M${x + 12} 240 q0 -34 6 -50 M${x + 24} 240 q6 -28 18 -38`}
        />
      ))}
      {[90, 540, 1020].map((x) => (
        <g key={x} className="cine-flower">
          <path d={`M${x} 240 L${x} 208`} />
          <circle cx={x} cy="200" r="8" />
          <circle cx={x} cy="200" r="2.6" className="cine-eye" />
        </g>
      ))}
    </svg>
  );
}

function Layer({ className, children }) {
  return (
    <div className={`cine-layer ${className}`} aria-hidden="true">
      <div className="cine-track">
        {children}
        {children}
      </div>
    </div>
  );
}

function SunMoon({ night }) {
  return (
    <div className={`cine-sunmoon${night ? ' is-night' : ''}`} aria-hidden="true">
      <svg viewBox="-60 -60 120 120">
        <g className="cine-sun">
          <circle r="27" />
          <path d="M0 -52 L0 -38 M0 38 L0 52 M-52 0 L-38 0 M38 0 L52 0 M-37 -37 L-27 -27 M27 27 L37 37 M37 -37 L27 -27 M-27 27 L-37 37" />
          <circle cx="-9" cy="-4" r="2.4" className="cine-eye" />
          <circle cx="9" cy="-4" r="2.4" className="cine-eye" />
          <path d="M-9 7 Q0 15 9 7" />
        </g>
        <g className="cine-moon-g">
          <path d="M22 -34 a40 40 0 1 0 18 62 a32 32 0 1 1 -18 -62 Z" />
          <path className="cine-spark" d="M34 -30 l3 10 10 3 -10 3 -3 10 -3 -10 -10 -3 10 -3 Z" />
        </g>
      </svg>
    </div>
  );
}


/* LIFEQUEST monochrome lock: black stage, white stickman, grey city.
   Overrides any colour left in CinematicStory.css; also adds the
   left2 bubble slot so a solo why -> how conversation can stack. */
const LIFEQUEST_STYLE = `
.cine-root { background: linear-gradient(180deg, #171717, #000 55%, #000); color: #fff; }
.cine-root .cine-nightwash { background: radial-gradient(circle at 12% 14%, rgba(255,255,255,.95) 0 1.6px, transparent 2.4px), radial-gradient(circle at 34% 8%, rgba(255,255,255,.9) 0 1.4px, transparent 2.2px), radial-gradient(circle at 56% 18%, rgba(255,255,255,.95) 0 1.6px, transparent 2.4px), radial-gradient(circle at 74% 10%, rgba(255,255,255,.85) 0 1.3px, transparent 2.1px), radial-gradient(circle at 90% 22%, rgba(255,255,255,.9) 0 1.5px, transparent 2.3px), linear-gradient(180deg, rgba(0,0,0,.55), rgba(0,0,0,.3) 58%, rgba(0,0,0,.12)); }
.cine-root .cine-sun circle:first-child { fill: #262626; }
.cine-root .cine-moon-g path:first-child { fill: #333; }
.cine-root .cine-cloud path { fill: rgba(255,255,255,.13); stroke: #8a8a8a; }
.cine-root .cine-hill { fill: #232323; stroke: #6f6f6f; }
.cine-root .cine-hill--far { fill: #161616; }
.cine-root .cine-tree-top { fill: #2b2b2b; }
.cine-root .cine-buildings path, .cine-root .cine-village path, .cine-root .cine-campus path { fill: #242424; stroke: #9a9a9a; }
.cine-root .cine-win { fill: #4d4d4d; }
.cine-root .cine-win.is-lit { fill: #fff; }
.cine-root .cine-road { background: linear-gradient(180deg, #1c1c1c, #333); }
.cine-root .cine-road::after { border-top-color: rgba(255,255,255,.35); }
.cine-root .cine-head { fill: #050505; }
.cine-root .cine-bag { fill: #454545; }
.cine-root .cine-saree { fill: rgba(255,255,255,.16); }
.cine-root .cine-window, .cine-root .cine-screen, .cine-root .cine-sign { fill: #262626; }
.cine-root .cine-board { fill: #202020; }
.cine-root .cine-chalk { stroke: #fff !important; }
.cine-root .cine-door-shape, .cine-root .cine-career-door.is-open rect { fill: #3d3d3d; }
.cine-root .cine-gate, .cine-root .cine-gate-arch { fill: rgba(255,255,255,.07); }
.cine-root .cine-envelope rect, .cine-root .cine-envelope--big rect { fill: #222; }
.cine-root .cine-seal { fill: #8a8a8a; }
.cine-root .cine-coin circle { fill: #fff; stroke: #fff; }
.cine-root .cine-coin-text, .cine-root .cine-coin-num { fill: #000; }
.cine-root .cine-lamp-glow { fill: rgba(255,255,255,.16); }
.cine-root .cine-books { fill: #333; }
.cine-root .cine-grass, .cine-root .cine-flower path { stroke: #8a8a8a; }
.cine-root .cine-flower circle:first-of-type { fill: #cfcfcf; }
.cine-root .cine-heart { fill: #e8e8e8; stroke: #fff; }
.cine-root .cine-thought circle { fill: rgba(20,20,20,.94); }
.cine-root .cine-hero-shadow { background: rgba(0,0,0,.7); }
.cine-root .cine-bubble { max-width: min(300px, 64vw); background: #111; border-color: #fff; box-shadow: 4px 5px 0 rgba(0,0,0,.85); }
.cine-root .cine-bubble::after { background: #111; border-right-color: #fff; border-bottom-color: #fff; }
.cine-root .cine-bubble--left2 { left: max(4vw, env(safe-area-inset-left)); top: 39%; transform-origin: bottom right; }
.cine-root .cine-bubble--left2::after { right: 34px; }
.cine-root .cine-caption { background: #111; color: #fff; border-color: #fff; box-shadow: 3px 3px 0 #555; font-size: clamp(22px, 3.6vw, 32px); }
.cine-root .cine-segbar { background: #333; border-color: #fff; }
.cine-root .cine-segbar.is-done { background: #fff; }
.cine-root .cine-segfill { background: #fff; }
@media (max-width: 640px) { .cine-root .cine-bubble--left2 { left: 3vw; top: 42%; } }
`;

/* ---------- main component ---------- */

export default function CinematicStory({ age = 'college', onDone }) {
  const young = age === 'kid' || age === 'teen';
  const [index, setIndex] = useState(0);
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [paused, setPaused] = useState(reduced);
  const doneRef = useRef(false);
  const rootRef = useRef(null);

  const scene = SCENES[index];
  const last = index === SCENES.length - 1;
  const wallet = index >= MOM_INDEX ? 100 : 0;
  const night = scene.place === 'night' || scene.place === 'citynight';

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone?.();
  }, [onDone]);

  const next = useCallback(() => {
    if (last) finish();
    else setIndex((i) => Math.min(i + 1, SCENES.length - 1));
  }, [last, finish]);

  const prev = useCallback(() => setIndex((i) => Math.max(i - 1, 0)), []);

  /* auto-advance, preserving remaining time across pause/play so the
     chapter fill bar stays in sync */
  const remainingRef = useRef(DURATION);
  const startedRef = useRef(0);
  useEffect(() => { remainingRef.current = DURATION; }, [index]);
  useEffect(() => {
    if (paused) return undefined;
    startedRef.current = Date.now();
    const t = setTimeout(next, remainingRef.current);
    return () => {
      clearTimeout(t);
      remainingRef.current = Math.max(
        0, remainingRef.current - (Date.now() - startedRef.current),
      );
    };
  }, [index, paused, next]);

  /* respect reduced-motion changes + pause when tab hidden */
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMq = (e) => { setReduced(e.matches); if (e.matches) setPaused(true); };
    const onVis = () => { if (document.hidden) setPaused(true); };
    mq.addEventListener?.('change', onMq);
    document.addEventListener('visibilitychange', onVis);
    rootRef.current?.focus({ preventScroll: true });
    return () => {
      mq.removeEventListener?.('change', onMq);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const onKey = (e) => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    else if (e.key === 'Escape') finish();
  };

  /* hero grows a little chapter by chapter; kit evolves bag -> cap -> tie */
  const baseScale = { kid: 0.8, teen: 0.9, college: 1, adult: 1.04 }[age] ?? 1;
  const heroScale = baseScale + (index / (SCENES.length - 1)) * 0.16;
  const heroStage = index >= 13 ? 'tie' : index >= 5 ? 'cap' : 'bag';

  return (
    <div
      ref={rootRef}
      className={`cine-root${paused ? ' is-paused' : ''}${reduced ? ' is-reduced' : ''}${night ? ' is-night' : ''}`}
      data-scene={scene.id}
      role="dialog"
      data-testid="costudy-story"
      aria-label="Your story"
      tabIndex={0}
      onClick={next}
      onKeyDown={onKey}
    >
      <style>{LIFEQUEST_STYLE}</style>

      {/* sky + parallax layers */}
      <SunMoon night={night} />
      <Layer className="cine-layer--clouds"><CloudsSegment /></Layer>
      <Layer className="cine-layer--hills"><HillsSegment /></Layer>
      <div key={scene.place} className="cine-midfade">
        <Layer className="cine-layer--mid"><MidSegment place={scene.place} /></Layer>
      </div>
      <div className="cine-nightwash" aria-hidden="true" />

      {/* road with moving dashes */}
      <div className="cine-road" aria-hidden="true">
        <div className="cine-road-track">
          {Array.from({ length: 48 }, (_, i) => <i key={i} />)}
        </div>
      </div>

      {/* scene prop + other characters */}
      <div key={scene.id} className="cine-prop">
        <Prop kind={scene.prop} />
      </div>

      {/* hero: always centre, always walking */}
      <div className="cine-hero" style={{ transform: `translateX(-50%) scale(${heroScale})` }} aria-hidden="true">
        <svg className="cine-hero-svg" viewBox="-46 -44 92 118">
          <StickG x={0} y={0} s={1.25} variant="hero" stage={heroStage} pose="walk" />
        </svg>
        <span className="cine-hero-shadow" />
      </div>

      {/* foreground grass / flowers / lamp posts sweep past */}
      <Layer className="cine-layer--fore"><ForegroundSegment /></Layer>

      {/* speech bubbles */}
      <div key={`bubbles-${scene.id}`} className="cine-bubbles" aria-live="polite">
        {scene.bubbles.map((b, i) => (
          <div
            key={i}
            className={`cine-bubble cine-bubble--${b.side}`}
            style={{ animationDelay: `${0.35 + i * 1.5}s` }}
          >
            <small>{young ? (b.whoY || b.who) : (b.whoB || b.who)}</small>
            <p>{young ? b.y : b.b}</p>
          </div>
        ))}
      </div>

      {/* wallet, top-left */}
      <div className="cine-wallet" aria-label={`Wallet ${wallet} rupees`}>
        <svg viewBox="0 0 44 34" aria-hidden="true">
          <rect x="3" y="6" width="38" height="25" rx="6" />
          <path d="M3 13 Q22 4 41 13" />
          <circle cx="33" cy="21" r="3.4" />
        </svg>
        <b key={wallet} className="cine-wallet-amount">₹{wallet}</b>
        {index === MOM_INDEX && <span className="cine-wallet-plus">+₹100</span>}
      </div>

      {/* chapter label */}
      <div className="cine-chapter" aria-hidden="true">
        <small>{index + 1} / {SCENES.length}</small>
        <span>{scene.chapter}</span>
      </div>

      {/* pause / play + skip */}
      <div className="cine-controls">
        <button
          type="button"
          className="cine-btn cine-btn--icon"
          aria-label={paused ? 'Play' : 'Pause'}
          onClick={(e) => { e.stopPropagation(); setPaused((p) => !p); }}
        >
          {paused ? (
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4 L20 12 L7 20 Z" /></svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4 L7 20 M17 4 L17 20" /></svg>
          )}
        </button>
        <button
          type="button"
          className="cine-btn"
          aria-label="Skip story"
          onClick={(e) => { e.stopPropagation(); finish(); }}
        >
          Skip
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5 L13 12 L4 19 Z M13 5 L22 12 L13 19 Z" />
          </svg>
        </button>
      </div>

      {/* caption + chapter progress bar + dots */}
      <div className="cine-bottom">
        <p key={`cap-${scene.id}`} className="cine-caption">
          {young ? scene.captionY : scene.captionB}
        </p>
        <div
          className="cine-progress"
          role="progressbar"
          aria-label="Story progress"
          aria-valuemin={0}
          aria-valuemax={SCENES.length}
          aria-valuenow={index + 1}
        >
          {SCENES.map((s, i) => (
            <span key={s.id} className={`cine-segbar${i < index ? ' is-done' : ''}${i === index ? ' is-now' : ''}`}>
              {i === index && <i key={`fill-${index}`} className="cine-segfill" />}
            </span>
          ))}
        </div>
        <div className="cine-dots">
          {SCENES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              className={`cine-dot${i === index ? ' is-now' : ''}${i < index ? ' is-done' : ''}`}
              aria-label={`Chapter ${i + 1}: ${s.chapter}`}
              onClick={(e) => { e.stopPropagation(); setIndex(i); }}
            />
          ))}
        </div>
        <p className="cine-tap">{last ? 'tap to begin your road' : 'tap'}</p>
      </div>
    </div>
  );
}
