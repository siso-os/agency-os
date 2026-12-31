// origin: siso build
// Six isometric business objects (shop, kitchen, van, bank, calendar, phone) drawn in the same 128x128 machined steel & accent hand.

const DEFS = `<defs>
<linearGradient id="__P__-top" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0" stop-color="var(--ob-m10)"/><stop offset="0.32" stop-color="var(--ob-m8)"/><stop offset="0.68" stop-color="var(--ob-m6)"/><stop offset="1" stop-color="var(--ob-m8)"/></linearGradient>
<linearGradient id="__P__-side" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0" stop-color="var(--ob-m7)"/><stop offset="0.45" stop-color="var(--ob-m4)"/><stop offset="1" stop-color="var(--ob-m2)"/></linearGradient>
<linearGradient id="__P__-dark" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0" stop-color="var(--ob-m4)"/><stop offset="0.5" stop-color="var(--ob-m2)"/><stop offset="1" stop-color="var(--ob-m1)"/></linearGradient>
<linearGradient id="__P__-rim" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0" stop-color="var(--ob-m10)"/><stop offset="0.45" stop-color="var(--ob-m6)"/><stop offset="1" stop-color="var(--ob-m3)"/></linearGradient>
<linearGradient id="__P__-in" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0" stop-color="var(--ob-m0)"/><stop offset="0.55" stop-color="var(--ob-m1)"/><stop offset="1" stop-color="var(--ob-m3)"/></linearGradient>
<linearGradient id="__P__-paper" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0" stop-color="var(--ob-m10)"/><stop offset="0.55" stop-color="var(--ob-m9)"/><stop offset="1" stop-color="var(--ob-m7)"/></linearGradient>
<linearGradient id="__P__-glass" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0" stop-color="var(--ob-g1)" stop-opacity="0.9"/><stop offset="0.42" stop-color="var(--ob-m2)" stop-opacity="0.94"/><stop offset="1" stop-color="var(--ob-m0)" stop-opacity="0.98"/></linearGradient>
<linearGradient id="__P__-acc" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0" stop-color="var(--ob-a4)"/><stop offset="0.3" stop-color="var(--ob-a3)"/><stop offset="0.68" stop-color="var(--ob-a2)"/><stop offset="1" stop-color="var(--ob-a0)"/></linearGradient>
<radialGradient id="__P__-orb" cx="30%" cy="24%" r="76%"><stop offset="0" stop-color="var(--ob-a4)"/><stop offset="0.28" stop-color="var(--ob-a3)"/><stop offset="0.6" stop-color="var(--ob-a2)"/><stop offset="1" stop-color="var(--ob-a0)"/></radialGradient>
<radialGradient id="__P__-glow"><stop offset="0" stop-color="var(--ob-a3)" stop-opacity="0.9"/><stop offset="0.42" stop-color="var(--ob-a2)" stop-opacity="0.38"/><stop offset="1" stop-color="var(--ob-a2)" stop-opacity="0"/></radialGradient>
<radialGradient id="__P__-sh"><stop offset="0" stop-color="var(--ob-sh)" stop-opacity="0.88"/><stop offset="0.56" stop-color="var(--ob-sh)" stop-opacity="0.46"/><stop offset="1" stop-color="var(--ob-sh)" stop-opacity="0"/></radialGradient>
</defs>`

export const BIZ_OBJECT_BODIES = {
  // Machined storefront with stepped plinth, fluted awning, bright glass display window and recessed door.
  shop: `${DEFS}
<ellipse cx="64" cy="103" rx="54" ry="18" fill="url(#__P__-sh)" opacity="0.84"/>
<g stroke-linecap="round" stroke-linejoin="round">
  <polygon points="14,81 64,57 114,81 64,105" fill="url(#__P__-rim)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <polygon points="14,81 64,105 64,109 14,85" fill="url(#__P__-side)" stroke="var(--ob-m0)" stroke-width="0.7"/>
  <polygon points="64,105 114,81 114,85 64,109" fill="url(#__P__-dark)" stroke="var(--ob-m0)" stroke-width="0.7"/>
  <polygon points="18,41 64,19 110,41 64,63" fill="url(#__P__-top)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <polygon points="18,41 64,63 64,101 18,79" fill="url(#__P__-side)" stroke="var(--ob-m0)" stroke-width="0.9"/>
  <polygon points="64,63 110,41 110,79 64,101" fill="url(#__P__-dark)" stroke="var(--ob-m0)" stroke-width="0.9"/>
  <polygon points="22,38 64,18 106,38 64,58" fill="url(#__P__-top)" stroke="var(--ob-m2)" stroke-width="0.8"/>
  <polygon points="28,38 64,21 100,38 64,55" fill="url(#__P__-in)" stroke="var(--ob-m6)" stroke-width="0.6"/>
  <polygon points="23,60 47,72 47,91 23,79" fill="url(#__P__-glass)" stroke="var(--ob-m8)" stroke-width="0.9"/>
  <line x1="27" y1="77" x2="38" y2="68" stroke="var(--ob-m10)" stroke-width="1.6" opacity="0.55"/>
  <line x1="33" y1="81" x2="43" y2="71" stroke="var(--ob-m10)" stroke-width="0.9" opacity="0.35"/>
  <polygon points="51,73 60,77 60,99 51,95" fill="url(#__P__-in)" stroke="var(--ob-m8)" stroke-width="0.8"/>
  <circle cx="58" cy="87" r="1.2" fill="var(--ob-m9)"/>
  <polygon points="71,68 102,53 102,75 71,90" fill="url(#__P__-glass)" stroke="var(--ob-m6)" stroke-width="0.8"/>
  <line x1="77" y1="84" x2="90" y2="61" stroke="var(--ob-m10)" stroke-width="1.4" opacity="0.35"/>
  <line x1="86" y1="80" x2="96" y2="62" stroke="var(--ob-m10)" stroke-width="0.8" opacity="0.25"/>
  <polygon points="15,43 24,39 73,63 63,68" fill="url(#__P__-paper)" stroke="var(--ob-m1)" stroke-width="0.7"/>
  <polygon points="15,43 63,68 59,75 11,50" fill="url(#__P__-top)" stroke="var(--ob-m1)" stroke-width="0.8"/>
  <polygon points="15,43 25,48 21,55 11,50" fill="url(#__P__-acc)" stroke="var(--ob-a0)" stroke-width="0.5"/>
  <polygon points="34,53 44,58 40,65 30,60" fill="url(#__P__-acc)" stroke="var(--ob-a0)" stroke-width="0.5"/>
  <polygon points="53,63 63,68 59,75 49,70" fill="url(#__P__-acc)" stroke="var(--ob-a0)" stroke-width="0.5"/>
  <path d="M11,50 Q16,56 21,55 Q25,60 30,60 Q35,66 40,65 Q44,71 49,70 Q54,76 59,75" fill="none" stroke="var(--ob-m10)" stroke-width="1" opacity="0.75"/>
  <polygon points="29,67 41,73 41,77 29,71" fill="url(#__P__-acc)" stroke="var(--ob-a0)" stroke-width="0.4"/>
  <ellipse cx="35" cy="72" rx="9" ry="5" fill="url(#__P__-glow)"/>
</g>`,

  // Commercial brushed-steel induction station with glowing burner coil, domed cloche and machined dials.
  kitchen: `${DEFS}
<ellipse cx="64" cy="103" rx="54" ry="18" fill="url(#__P__-sh)" opacity="0.86"/>
<g stroke-linecap="round" stroke-linejoin="round">
  <polygon points="15,61 64,37 113,61 64,85" fill="url(#__P__-top)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <polygon points="15,61 64,85 64,101 15,77" fill="url(#__P__-side)" stroke="var(--ob-m0)" stroke-width="0.9"/>
  <polygon points="64,85 113,61 113,77 64,101" fill="url(#__P__-dark)" stroke="var(--ob-m0)" stroke-width="0.9"/>
  <polygon points="21,60 64,39 107,60 64,81" fill="url(#__P__-in)" stroke="var(--ob-m6)" stroke-width="0.7"/>
  <polygon points="22,68 58,86 58,95 22,77" fill="url(#__P__-in)" stroke="var(--ob-m5)" stroke-width="0.7"/>
  <circle cx="29" cy="76" r="3" fill="url(#__P__-rim)" stroke="var(--ob-m1)" stroke-width="0.7"/>
  <circle cx="40" cy="81.5" r="3" fill="url(#__P__-rim)" stroke="var(--ob-m1)" stroke-width="0.7"/>
  <circle cx="51" cy="87" r="3" fill="url(#__P__-orb)" stroke="var(--ob-a0)" stroke-width="0.6"/>
  <ellipse cx="51" cy="87" rx="7" ry="4" fill="url(#__P__-glow)"/>
  <ellipse cx="83" cy="59" rx="15.5" ry="8.2" fill="var(--ob-m0)" stroke="var(--ob-m5)" stroke-width="0.8"/>
  <ellipse cx="83" cy="59" rx="11" ry="5.8" fill="none" stroke="url(#__P__-acc)" stroke-width="2.1"/>
  <ellipse cx="83" cy="59" rx="6" ry="3.2" fill="none" stroke="var(--ob-a3)" stroke-width="1.4" opacity="0.9"/>
  <ellipse cx="83" cy="59" rx="15" ry="8" fill="url(#__P__-glow)"/>
  <ellipse cx="50" cy="57" rx="23" ry="11.5" fill="url(#__P__-top)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <ellipse cx="50" cy="56" rx="20" ry="9.5" fill="url(#__P__-dark)" stroke="var(--ob-m7)" stroke-width="0.6"/>
  <path d="M31,56 C31,32 69,32 69,56 C69,62 31,62 31,56 Z" fill="url(#__P__-top)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <path d="M34,53 C34,37 66,37 66,53" fill="none" stroke="var(--ob-m4)" stroke-width="1" opacity="0.6"/>
  <path d="M37,46 C41,38 52,36 58,40" fill="none" stroke="var(--ob-m10)" stroke-width="3" opacity="0.85"/>
  <path d="M50,36 L50,30" stroke="var(--ob-m2)" stroke-width="3.2"/>
  <ellipse cx="50" cy="28" rx="5.2" ry="3.8" fill="url(#__P__-orb)" stroke="var(--ob-a0)" stroke-width="0.7"/>
  <path d="M80,45 C77,39 84,36 82,29 M88,43 C85,37 92,34 90,27" fill="none" stroke="var(--ob-m9)" stroke-width="1.5" opacity="0.72"/>
</g>`,

  // Solid isometric delivery van with clean brushed panels, smoked cab glass, wheel arches and glowing headlamp.
  van: `${DEFS}
<ellipse cx="64" cy="103" rx="54" ry="18" fill="url(#__P__-sh)" opacity="0.88"/>
<g stroke-linecap="round" stroke-linejoin="round">
  <!-- Cargo roof: A(16,44) B(44,30) C(82,49) D(54,63) -->
  <polygon points="16,44 44,30 82,49 54,63" fill="url(#__P__-paper)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <polygon points="22,43 44,32 76,48 54,59" fill="url(#__P__-top)" stroke="var(--ob-m3)" stroke-width="0.6"/>
  <line x1="25" y1="45" x2="54" y2="30" stroke="var(--ob-m10)" stroke-width="1.6" opacity="0.55"/>
  <!-- Long cargo side facing down-left (lit steel) -->
  <polygon points="16,44 54,63 54,90 16,71" fill="url(#__P__-side)" stroke="var(--ob-m0)" stroke-width="0.9"/>
  <!-- Recessed cargo panel line -->
  <polygon points="20,50 50,65 50,82 20,67" fill="url(#__P__-top)" opacity="0.38" stroke="var(--ob-m2)" stroke-width="0.5"/>
  <!-- Lower cargo accent stripe parallel to side edge -->
  <polygon points="16,61 54,80 54,84 16,65" fill="url(#__P__-acc)" stroke="var(--ob-a0)" stroke-width="0.4"/>
  <!-- Rear edge skirt / bumper on left -->
  <polygon points="14,69 54,89 54,93 14,73" fill="url(#__P__-rim)" stroke="var(--ob-m0)" stroke-width="0.7"/>
  <!-- Cab roof extension (slightly lower than cargo) -->
  <polygon points="54,63 82,49 90,53 62,67" fill="url(#__P__-top)" stroke="var(--ob-m1)" stroke-width="0.8"/>
  <!-- Cab side facing down-left -->
  <polygon points="54,63 62,67 74,80 86,86 86,102 54,86" fill="url(#__P__-side)" stroke="var(--ob-m0)" stroke-width="0.9"/>
  <!-- Cab side door window (sloped down-right) -->
  <polygon points="57,68 62,70.5 70,79 57,72.5" fill="url(#__P__-glass)" stroke="var(--ob-m8)" stroke-width="0.7"/>
  <!-- Cab door seam + handle -->
  <line x1="56" y1="65" x2="56" y2="87" stroke="var(--ob-m1)" stroke-width="0.8"/>
  <line x1="60" y1="81" x2="64" y2="83" stroke="var(--ob-m9)" stroke-width="1.2"/>
  <!-- Accent stripe continues onto cab door -->
  <polygon points="54,80 86,96 86,99.5 54,83.5" fill="url(#__P__-acc)" stroke="var(--ob-a0)" stroke-width="0.4"/>
  <!-- Sloped windshield facing front-right -->
  <polygon points="62,67 90,53 102,66 74,80" fill="url(#__P__-glass)" stroke="var(--ob-m8)" stroke-width="0.9"/>
  <line x1="72" y1="74" x2="84" y2="59" stroke="var(--ob-m10)" stroke-width="2" opacity="0.52"/>
  <line x1="80" y1="73" x2="90" y2="61" stroke="var(--ob-m10)" stroke-width="1" opacity="0.32"/>
  <!-- Hood top -->
  <polygon points="74,80 102,66 112,71 84,85" fill="url(#__P__-paper)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <!-- Far front wheel peeking subtly under the nose (drawn behind front bumper) -->
  <ellipse cx="101" cy="91" rx="5.2" ry="6.4" transform="rotate(-14 101 91)" fill="var(--ob-m0)" stroke="var(--ob-m5)" stroke-width="0.9"/>
  <!-- Front grille & bumper face (down-right, dark) -->
  <polygon points="84,85 112,71 112,87 84,101" fill="url(#__P__-dark)" stroke="var(--ob-m0)" stroke-width="0.9"/>
  <polygon points="88,88 108,78 108,85 88,95" fill="url(#__P__-in)" stroke="var(--ob-m6)" stroke-width="0.6"/>
  <line x1="90" y1="90.5" x2="106" y2="82.5" stroke="var(--ob-m7)" stroke-width="0.7"/>
  <!-- Glowing headlamps -->
  <ellipse cx="89" cy="87" rx="5.5" ry="3.6" fill="url(#__P__-glow)"/>
  <polygon points="85.5,86 90.5,83.5 90.5,87.5 85.5,90" fill="var(--ob-a4)" stroke="var(--ob-a1)" stroke-width="0.5"/>
  <polygon points="105.5,76 110.5,73.5 110.5,77.5 105.5,80" fill="var(--ob-a4)" stroke="var(--ob-a1)" stroke-width="0.5"/>
  <!-- Front bumper lip -->
  <polygon points="83,98 113,83 113,88 83,103" fill="url(#__P__-rim)" stroke="var(--ob-m0)" stroke-width="0.7"/>
  <!-- Side mirror -->
  <polygon points="68,71 71,72.5 71,78 68,76.5" fill="url(#__P__-dark)" stroke="var(--ob-m1)" stroke-width="0.6"/>
  <!-- Wheels seated cleanly in dark arches along the down-left side -->
  <ellipse cx="32" cy="81" rx="7.6" ry="9.8" transform="rotate(-14 32 81)" fill="url(#__P__-in)" stroke="var(--ob-m7)" stroke-width="1.2"/>
  <ellipse cx="32" cy="81" rx="3.8" ry="4.9" transform="rotate(-14 32 81)" fill="url(#__P__-top)"/>
  <ellipse cx="67" cy="98" rx="7.8" ry="9.8" transform="rotate(-14 67 98)" fill="url(#__P__-in)" stroke="var(--ob-m8)" stroke-width="1.2"/>
  <ellipse cx="67" cy="98" rx="4" ry="5" transform="rotate(-14 67 98)" fill="url(#__P__-top)"/>
</g>`,

  // Machined vault bank block with stepped plinth, fluted columns, round spoked vault door and glowing seal.
  bank: `${DEFS}
<ellipse cx="64" cy="104" rx="54" ry="18" fill="url(#__P__-sh)" opacity="0.88"/>
<g stroke-linecap="round" stroke-linejoin="round">
  <polygon points="13,77 64,52 115,77 64,102" fill="url(#__P__-top)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <polygon points="13,77 64,102 64,107 13,82" fill="url(#__P__-side)" stroke="var(--ob-m0)" stroke-width="0.8"/>
  <polygon points="64,102 115,77 115,82 64,107" fill="url(#__P__-dark)" stroke="var(--ob-m0)" stroke-width="0.8"/>
  <polygon points="20,71 64,49 108,71 64,93" fill="url(#__P__-top)" stroke="var(--ob-m2)" stroke-width="0.8"/>
  <polygon points="25,42 64,23 103,42 64,61" fill="url(#__P__-top)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <polygon points="25,42 64,61 64,87 25,68" fill="url(#__P__-side)" stroke="var(--ob-m0)" stroke-width="0.9"/>
  <polygon points="64,61 103,42 103,68 64,87" fill="url(#__P__-dark)" stroke="var(--ob-m0)" stroke-width="0.9"/>
  <g stroke="var(--ob-m1)" stroke-width="0.7">
    <polygon points="30,46 37,49.5 37,71 30,67.5" fill="url(#__P__-paper)"/>
    <polygon points="42.5,52 49.5,55.5 49.5,77 42.5,73.5" fill="url(#__P__-paper)"/>
    <polygon points="55,58 62,61.5 62,83 55,79.5" fill="url(#__P__-paper)"/>
    <line x1="33.5" y1="49" x2="33.5" y2="69" stroke="var(--ob-m5)" stroke-width="0.7"/>
    <line x1="46" y1="55" x2="46" y2="75" stroke="var(--ob-m5)" stroke-width="0.7"/>
    <line x1="58.5" y1="61" x2="58.5" y2="81" stroke="var(--ob-m5)" stroke-width="0.7"/>
  </g>
  <polygon points="71,62 96,50 96,74 71,86" fill="url(#__P__-in)" stroke="var(--ob-m7)" stroke-width="0.8"/>
  <ellipse cx="83.5" cy="68" rx="8.2" ry="9.6" fill="url(#__P__-rim)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <ellipse cx="83.5" cy="68" rx="5.2" ry="6.2" fill="url(#__P__-dark)" stroke="var(--ob-m7)" stroke-width="0.6"/>
  <ellipse cx="83.5" cy="68" rx="9" ry="7" fill="url(#__P__-glow)"/>
  <circle cx="83.5" cy="68" r="2.6" fill="url(#__P__-orb)" stroke="var(--ob-a0)" stroke-width="0.5"/>
  <line x1="79" y1="64" x2="88" y2="72" stroke="var(--ob-m9)" stroke-width="1"/>
  <line x1="79" y1="72" x2="88" y2="64" stroke="var(--ob-m9)" stroke-width="1"/>
  <polygon points="21,37 64,16 107,37 64,58" fill="url(#__P__-top)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <polygon points="21,37 64,58 64,63 21,42" fill="url(#__P__-side)" stroke="var(--ob-m0)" stroke-width="0.7"/>
  <polygon points="64,58 107,37 107,42 64,63" fill="url(#__P__-dark)" stroke="var(--ob-m0)" stroke-width="0.7"/>
  <polygon points="64,10 107,35 64,56 21,35" fill="url(#__P__-paper)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <polygon points="64,16 95,35 64,50 33,35" fill="url(#__P__-top)" stroke="var(--ob-m3)" stroke-width="0.7"/>
  <circle cx="64" cy="34" r="5.5" fill="url(#__P__-orb)" stroke="var(--ob-a0)" stroke-width="0.7"/>
</g>`,

  // Crisp machined aluminum desk calendar with bright page face, twin chrome rings and glowing today tile.
  calendar: `${DEFS}
<ellipse cx="64" cy="103" rx="50" ry="17" fill="url(#__P__-sh)" opacity="0.86"/>
<g stroke-linecap="round" stroke-linejoin="round">
  <polygon points="24,84 68,62 106,80 62,102" fill="url(#__P__-in)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <polygon points="62,102 106,80 86,32 46,52" fill="url(#__P__-dark)" stroke="var(--ob-m0)" stroke-width="0.9"/>
  <polygon points="20,76 46,52 86,32 60,56" fill="url(#__P__-top)" stroke="var(--ob-m1)" stroke-width="0.8"/>
  <polygon points="20,34 46,21 86,40 60,53" fill="url(#__P__-top)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <polygon points="20,34 60,53 60,96 20,77" fill="url(#__P__-side)" stroke="var(--ob-m0)" stroke-width="0.9"/>
  <polygon points="23,39 57,55 57,91 23,75" fill="url(#__P__-paper)" stroke="var(--ob-m4)" stroke-width="0.7"/>
  <polygon points="23,39 57,55 57,63 23,47" fill="url(#__P__-acc)" stroke="var(--ob-a0)" stroke-width="0.5"/>
  <polygon points="27,51 34,54.5 34,60.5 27,57" fill="var(--ob-m6)" stroke="var(--ob-m4)" stroke-width="0.4"/>
  <polygon points="37,56 44,59.5 44,65.5 37,62" fill="var(--ob-m6)" stroke="var(--ob-m4)" stroke-width="0.4"/>
  <polygon points="47,61 54,64.5 54,70.5 47,67" fill="url(#__P__-acc)" stroke="var(--ob-a0)" stroke-width="0.5"/>
  <ellipse cx="50.5" cy="65.5" rx="8" ry="5.5" fill="url(#__P__-glow)"/>
  <polygon points="27,62 34,65.5 34,71.5 27,68" fill="var(--ob-m5)" stroke="var(--ob-m3)" stroke-width="0.4"/>
  <polygon points="37,67 44,70.5 44,76.5 37,73" fill="var(--ob-m5)" stroke="var(--ob-m3)" stroke-width="0.4"/>
  <polygon points="47,72 54,75.5 54,81.5 47,78" fill="var(--ob-m5)" stroke="var(--ob-m3)" stroke-width="0.4"/>
  <polygon points="27,73 34,76.5 34,82.5 27,79" fill="var(--ob-m4)"/>
  <polygon points="37,78 44,81.5 44,87.5 37,84" fill="var(--ob-m4)"/>
  <path d="M27,37 C27,23 36,21 37,33" fill="none" stroke="var(--ob-m2)" stroke-width="4.4"/>
  <path d="M27,37 C27,23 36,21 37,33" fill="none" stroke="var(--ob-m10)" stroke-width="2.1"/>
  <path d="M39,43 C39,29 48,27 49,39" fill="none" stroke="var(--ob-m2)" stroke-width="4.4"/>
  <path d="M39,43 C39,29 48,27 49,39" fill="none" stroke="var(--ob-m10)" stroke-width="2.1"/>
  <path d="M51,49 C51,35 60,33 61,45" fill="none" stroke="var(--ob-m2)" stroke-width="4.4"/>
  <path d="M51,49 C51,35 60,33 61,45" fill="none" stroke="var(--ob-m10)" stroke-width="2.1"/>
</g>`,

  // Slim titanium smartphone resting on a low machined magnetic charging puck with glowing notification card.
  phone: `${DEFS}
<ellipse cx="64" cy="103" rx="42" ry="14" fill="url(#__P__-sh)" opacity="0.88"/>
<g stroke-linecap="round" stroke-linejoin="round">
  <!-- Low circular brushed charging puck -->
  <ellipse cx="64" cy="94" rx="28" ry="12.5" fill="url(#__P__-dark)" stroke="var(--ob-m0)" stroke-width="0.9"/>
  <ellipse cx="64" cy="91" rx="28" ry="12.5" fill="url(#__P__-top)" stroke="var(--ob-m1)" stroke-width="0.9"/>
  <ellipse cx="64" cy="91" rx="19" ry="8" fill="none" stroke="url(#__P__-acc)" stroke-width="1.6" opacity="0.85"/>
  <ellipse cx="64" cy="91" rx="22" ry="9.5" fill="url(#__P__-glow)" opacity="0.5"/>
  <!-- Slim rounded smartphone in exact 2:1 isometric projection -->
  <g transform="translate(45,16) matrix(0.894 0.447 0 1 0 0)">
    <!-- Back/side titanium edge -->
    <rect x="6" y="-2.5" width="38" height="72" rx="7.5" fill="url(#__P__-dark)" stroke="var(--ob-m0)" stroke-width="1"/>
    <!-- Front brushed titanium frame -->
    <rect x="0" y="0" width="38" height="72" rx="7.5" fill="url(#__P__-rim)" stroke="var(--ob-m1)" stroke-width="1"/>
    <!-- Side buttons -->
    <rect x="42.5" y="18" width="2" height="10" rx="1" fill="var(--ob-m8)"/>
    <!-- Edge-to-edge dark glass screen -->
    <rect x="2.6" y="2.6" width="32.8" height="66.8" rx="5.5" fill="url(#__P__-glass)" stroke="var(--ob-m8)" stroke-width="0.8"/>
    <!-- Dynamic Island camera pill -->
    <rect x="13" y="5.5" width="12" height="3.2" rx="1.6" fill="var(--ob-m0)"/>
    <!-- Crisp diagonal glass sheen -->
    <path d="M5,46 L27,10 L32,10 L9,52 Z" fill="var(--ob-m10)" opacity="0.16"/>
    <!-- Glowing notification card on screen -->
    <rect x="6" y="22" width="26" height="14" rx="3" fill="url(#__P__-acc)" stroke="var(--ob-a0)" stroke-width="0.5"/>
    <circle cx="11.5" cy="29" r="3" fill="var(--ob-a4)" opacity="0.9"/>
    <line x1="17" y1="27" x2="28" y2="27" stroke="var(--ob-m10)" stroke-width="1.6" opacity="0.9"/>
    <line x1="17" y1="31" x2="25" y2="31" stroke="var(--ob-m10)" stroke-width="1.2" opacity="0.65"/>
    <!-- Quiet rows underneath -->
    <rect x="6" y="40" width="26" height="5" rx="2" fill="var(--ob-m4)" opacity="0.55"/>
    <rect x="6" y="48" width="20" height="4" rx="2" fill="var(--ob-m3)" opacity="0.45"/>
    <!-- Home indicator bar -->
    <rect x="12" y="64" width="14" height="1.8" rx="0.9" fill="var(--ob-m9)" opacity="0.75"/>
  </g>
</g>`,
} as const

export type BizObjectName = keyof typeof BIZ_OBJECT_BODIES
