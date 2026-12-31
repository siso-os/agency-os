// pagecheck.js: the rules a script can check on a rendered page. `uihub check <url>` evaluates this in a headless tab
// (camofox) and reads back one JSON string. Each check names the rule it holds (principles/, the Operator's FIT-RULES).
(() => {
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "svg", "SVG", "path", "PATH", "HEAD", "META", "LINK"]);
  // [data-uihub-exempt] marks a region that shows someone else's UI (product-art mockups, live component demos): none of its parts are judged
  const all = [...document.body.querySelectorAll("*")].filter(e => !SKIP.has(e.tagName) && !e.closest("svg") && !e.closest("[data-uihub-exempt]"));
  const memo = new Map(), S = e => { let s = memo.get(e); if (!s) memo.set(e, s = getComputedStyle(e)); return s; };
  const px = v => parseFloat(v) || 0;
  const clear = c => !c || c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c);
  // a closed <details> still gives its links a size in Chrome; checkVisibility() knows nobody can see them
  const shown = e => { if (e.checkVisibility && !e.checkVisibility()) return false; const r = e.getBoundingClientRect(), s = S(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0; };
  const where = e => { const out = []; for (let n = e, i = 0; n && n.nodeType === 1 && n !== document.body && i < 4; n = n.parentElement, i++) {
      let s = n.tagName.toLowerCase(); if (n.id) { out.unshift(s + "#" + n.id); break; }
      const c = [...n.classList].filter(c => !/^(css-|sc-|_)/.test(c) && c.length < 30).slice(0, 2); if (c.length) s += "." + c.join(".");
      out.unshift(s); } return out.join(" > "); };
  const full = e => (e.innerText || e.textContent || "").trim().replace(/\s+/g, " "), text = e => full(e).slice(0, 60);
  const sample = (list, f) => list.slice(0, 5).map(f);
  const vis = all.filter(shown);

  // rule 7 + FIT-RULES "no box in a box": a framed block (border on all four sides, or a shadow) inside another
  const NOT_BOX = new Set(["INPUT", "TEXTAREA", "SELECT", "BUTTON", "IMG", "VIDEO", "CANVAS", "IFRAME", "PRE", "CODE", "TABLE", "THEAD", "TBODY", "TR", "TD", "TH", "HR"]);
  // an inset ring (box-shadow: inset 0 0 0 1px) draws a frame as surely as a border does
  const layers = v => (v && v !== "none") ? v.split(/,(?![^(]*\))/) : [];
  const ring = s => layers(s.boxShadow).some(l => /inset/.test(l) && !/rgba\([^)]*,\s*0\)/.test(l) && /(^|\s)0px 0px 0px [1-9][\d.]*px/.test(l.replace(/\b(rgba?|color|oklab|oklch|lab|lch|hsla?)\([^)]*\)/g, "").trim()));
  // a group of controls (segmented control, tab list, toolbar) is one control, not a box
  const CONTROL_GROUP = "[role=group],[role=radiogroup],[role=tablist],[role=toolbar],[role=search]";
  const framed = e => { if (NOT_BOX.has(e.tagName) || e.matches(CONTROL_GROUP)) return false; const r = e.getBoundingClientRect(); if (r.width < 120 || r.height < 48) return false;
    const s = S(e), sides = ["Top", "Right", "Bottom", "Left"].every(k => px(s[`border${k}Width`]) >= 1 && s[`border${k}Style`] !== "none" && !clear(s[`border${k}Color`]));
    return sides || layers(s.boxShadow).some(l => !/inset/.test(l)) || ring(s); };
  const boxes = new Set(vis.filter(framed)), nested = [];
  // a box drawn mostly outside its framed parent (a menu dropping below a nav bar) is a pop-up, not a box in that box
  const within = (b, p) => { const r = b.getBoundingClientRect(), q = p.getBoundingClientRect();
    const w = Math.min(r.right, q.right) - Math.max(r.left, q.left), h = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
    return w > 0 && h > 0 && w * h >= 0.5 * r.width * r.height; };
  for (const b of boxes) for (let p = b.parentElement; p && p !== document.body; p = p.parentElement) if (boxes.has(p)) { if (within(b, p)) nested.push([b, p]); break; }

  // FIT-RULES "at most three type sizes per band": bands are [data-band], else the children of <main> (one wrapper deep)
  let bands = [...document.querySelectorAll("[data-band]")].filter(shown);
  if (!bands.length) { const m = document.querySelector("main") || document.body; bands = [...m.children].filter(shown);
    if (bands.length === 1) bands = [...bands[0].children].filter(shown); }
  bands = bands.filter(b => { const r = b.getBoundingClientRect(); return r.width >= 200 && r.height >= 40; });
  const typeBands = bands.map(b => { const sizes = new Set();
    for (const e of [b, ...b.querySelectorAll("*")]) if (shown(e) && !e.closest("[data-uihub-exempt]") && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) sizes.add(Math.round(px(S(e).fontSize) * 2) / 2);
    return { band: where(b), head: text(b).slice(0, 40), sizes: [...sizes].sort((a, b) => a - b) }; }).filter(b => b.sizes.length > 3);

  // rule 14 "real icons": characters that draw as emoji (emoji presentation, or any emoji with VS16); ❯ ★ ✓ → are type.
  // Flagged where an emoji works as an icon: the text is only emoji, or an emoji leads a label ("🚀 Launch"). An emoji
  // inside someone's own words (a creator's video title, a quote) is their text, not our icon.
  const EMOJI = /\p{Emoji_Presentation}|\p{Emoji}\uFE0F/u, EMOJI_ALL = /(?:\p{Emoji_Presentation}|\p{Emoji}\uFE0F|\p{Emoji_Modifier}|\u200D|\uFE0F|\s)+/gu;
  const asIcon = t => { t = t.trim(); const rest = t.replace(EMOJI_ALL, ""); return !rest || new RegExp("^(?:" + EMOJI.source + ")", "u").test(t); };
  const emoji = []; const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) { const m = n.textContent.match(EMOJI); if (m && asIcon(n.textContent) && n.parentElement && shown(n.parentElement) && !n.parentElement.closest("code,pre,script,style,blockquote,q,[data-uihub-exempt]")) emoji.push([m[0], n.parentElement]); }

  // rule 14: no left accent lines (one coloured side, an inset bar shadow, or a thin absolute ::before bar)
  const accent = vis.filter(e => { const s = S(e), r = e.getBoundingClientRect(); if (r.height < 14) return false;
    const L = px(s.borderLeftWidth) >= 2 && s.borderLeftStyle !== "none" && !clear(s.borderLeftColor) && px(s.borderTopWidth) < 1 && px(s.borderRightWidth) < 1 && px(s.borderBottomWidth) < 1;
    const inset = /inset\s+[2-8]px\s+0px\s+0px/.test(s.boxShadow);
    const b = getComputedStyle(e, "::before"), bar = b.content !== "none" && b.position === "absolute" && px(b.width) >= 2 && px(b.width) <= 6 && px(b.height) >= 16 && !clear(b.backgroundColor);
    return L || inset || bar; });

  // rule 14 "one set of tokens": colour literals written inline (a style attribute with a hex, rgb or hsl colour)
  const inline = all.filter(e => /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch)\(/i.test(e.getAttribute("style") || ""));
  const palette = new Set(); for (const e of vis) { const s = S(e); for (const c of [s.color, s.backgroundColor, s.borderTopColor]) if (!clear(c)) palette.add(c); }

  // a11y: something that looks clickable (pointer) but is not a control, a link or a role (the "clickable div")
  const ROLE = /^(button|link|tab|menuitem\w*|option|checkbox|radio|switch|treeitem|row|gridcell|slider|combobox)$/;
  const CTRL = new Set(["A", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "LABEL", "SUMMARY", "OPTION", "VIDEO", "AUDIO"]);
  const pointer = vis.filter(e => S(e).cursor === "pointer" && !CTRL.has(e.tagName) && !ROLE.test(e.getAttribute("role") || "") && !e.hasAttribute("tabindex")
    && !e.closest("a,button,label,summary,[role=button],[role=link],[tabindex]") && !(e.parentElement && S(e.parentElement).cursor === "pointer"));

  // rule 13 "motion has a job": keyframe animation on the page needs a prefers-reduced-motion rule
  let reducedRules = 0, unreadable = 0; const scan = rules => { for (const r of rules) { if (r.media && /prefers-reduced-motion/.test(r.media.mediaText)) reducedRules++; if (r.cssRules) scan(r.cssRules); } };
  for (const sh of document.styleSheets) { try { scan(sh.cssRules); } catch (e) { unreadable++; } }
  const animated = vis.filter(e => { const s = S(e); return s.animationName !== "none" && px(s.animationDuration) > 0; });

  // rule 9 + FIT-RULES "empty = one line": an empty message with its icon or picture taller than about two lines
  const EMPTY = /^(no |nothing\b|empty\b|none yet|0 results|you have no|there (are|is) no)/i, tall = [];
  const tw2 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw2.nextNode());) { const t = n.textContent.trim(); if (!EMPTY.test(t) || t.length > 60 || !n.parentElement || !shown(n.parentElement) || full(n.parentElement).length > t.length + 12 || n.parentElement.closest("th,thead,li,dd,dt,code,pre,td:not([colspan]),[data-uihub-exempt]")) continue;
    // the empty state is the largest box around the message that holds no other words (its icon, picture or padding)
    // it stops at a titled section: a column or band with its own heading is not part of the empty state
    const titled = (p, b) => [...p.querySelectorAll("h1,h2,h3,h4,h5,h6,legend")].some(h => !b.contains(h));
    let box = n.parentElement; while (box.parentElement && box.parentElement !== document.body && full(box.parentElement).length <= t.length + 12 && !titled(box.parentElement, box)) box = box.parentElement;
    const lh = px(S(n.parentElement).lineHeight) || px(S(n.parentElement).fontSize) * 1.3, h = box.getBoundingClientRect().height;
    if (h > lh * 2.6) tall.push([t.slice(0, 50), box, Math.round(h), Math.round(lh)]); }

  const broken = [...document.images].filter(i => i.complete && !i.naturalWidth && shown(i));

  // which page this is: a single-page app keeps one title on every route, so its not-found screen passes as the page
  // asked for unless the check says what it saw. The first shown h1 in <main>, then anywhere; else the first shown
  // heading (h2 to h6, role=heading) in <main>, then anywhere. A heading in someone else's UI or hidden from readers is skipped.
  const main = document.querySelector("main,[role=main]");
  const heads = (sel, scope) => scope ? [...scope.querySelectorAll(sel)].filter(e => shown(e) && !e.closest("[data-uihub-exempt],[aria-hidden=true]") && full(e)) : [];
  const ANY_HEADING = "h1,h2,h3,h4,h5,h6,[role=heading]";
  const pageHead = [heads("h1", main), heads("h1", document.body), heads(ANY_HEADING, main), heads(ANY_HEADING, document.body)].find(l => l.length)?.[0];
  const heading = pageHead ? { text: full(pageHead).slice(0, 120), level: /^H[1-6]$/.test(pageHead.tagName) ? +pageHead.tagName[1] : (+pageHead.getAttribute("aria-level") || 2) } : null;

  // a not-found page is not the page asked for (else every rule can pass on a 404). Signals: the HTTP status (the
  // caller's globalThis.__pagecheckStatus, else the navigation entry's responseStatus where the browser has it), or a
  // title or heading that says not found. globalThis.__pagecheckExpect = "<words>" names the page meant: the check fails
  // unless the heading or title holds those words (case and spacing aside), and a page that holds them passes even on a
  // 404 (a not-found page checked on purpose). Without it, any not-found signal fails. Callers that set neither see a new key only.
  const NF = /\b404\b|\bnot found\b|\b(?:page|this) (?:is ?n['’]t|is not) here\b|page (?:could ?n[o'’]t|can ?n[o'’]t) be found|\b(?:does ?n[o'’]t|does not|no longer) exists?\b/i;
  const status = +globalThis.__pagecheckStatus || +(performance.getEntriesByType?.("navigation")?.[0]?.responseStatus) || 0;
  const said = [document.title, heading && heading.text].filter(Boolean);
  const nfSignals = [...(status >= 400 ? [`HTTP ${status}`] : []), ...said.filter(t => NF.test(t)).map(t => `"${t.slice(0, 60)}"`)];
  const norm = t => String(t || "").toLowerCase().replace(/\s+/g, " ").trim();
  const expect = norm(globalThis.__pagecheckExpect);
  const expected = expect ? said.some(t => norm(t).includes(expect)) : null;
  const notFound = expect ? !expected : nfSignals.length > 0;

  // kit: a dashboard sits in a kit shell (packages/ui/kit: .k-app, .k-topapp) or a shell that says it is one ([data-kit-shell])
  const shell = document.querySelector(".k-app, .k-topapp, [data-kit-shell]");
  // a sign-in page (Clerk's own sign-in or sign-up, or a page marked [data-surface="auth"]) with no shell is an auth surface:
  // the checker judges it by the every-surface rules only, so a signed-out dashboard is not failed for its missing shell
  const auth = !shell && !!document.querySelector('.cl-signIn-root, .cl-signUp-root, [data-surface="auth"]');

  // craft floor: the page never scrolls sideways
  // Mobile Chrome can zoom out to fit a wide element, inflating innerWidth along with it.
  const root = document.documentElement, layoutWidth = document.compatMode === "BackCompat" ? document.body.clientWidth : root.clientWidth, wide = root.scrollWidth - layoutWidth;
  // the culprits: the deepest elements past the window's edge, leaving out what sits inside its own sideways scroller
  const scrolls = e => { for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) if (/(auto|scroll|hidden|clip)/.test(S(n).overflowX)) return true; return false; };
  const spill = wide > 1 ? vis.filter(e => e.getBoundingClientRect().right > layoutWidth + 1 && !scrolls(e) && ![...e.children].some(c => c.getBoundingClientRect().right > layoutWidth + 1)) : [];

  // item pattern: one view at a time ("it just seems like an infinite scroll"); the tallest scroller is the page's length.
  // A scroller counts when it is the page's main column (at least 55% of the window wide); a panel that scrolls inside
  // itself beside others (a transcript column, the open view of a fitted item) is one view, not the page.
  let tallest = Math.max(root.scrollHeight, document.body.scrollHeight);
  for (const e of vis) { const s = S(e); if (/(auto|scroll)/.test(s.overflowY) && e.clientHeight >= innerHeight * 0.5 && e.clientWidth >= innerWidth * 0.55) tallest = Math.max(tallest, e.scrollHeight); }
  const screens = tallest / innerHeight;

  // rule 8 "a list beats a pile of cards": six or more framed siblings holding only words, laid out in two or more columns
  const piles = [];
  for (const p of new Set(vis.map(e => e.parentElement).filter(Boolean))) {
    const kids = [...p.children].filter(k => shown(k) && framed(k)); if (kids.length < 6) continue;
    const wordy = kids.filter(k => !k.querySelector("img,video,canvas,picture,iframe") && ![...k.querySelectorAll("svg")].some(g => { const r = g.getBoundingClientRect(); return r.width > 48 && r.height > 48; }));
    const cols = new Set(wordy.map(k => Math.round(k.getBoundingClientRect().left))).size;
    if (wordy.length >= 6 && cols >= 2) piles.push([p, wordy.length, cols]); }

  // colour maths for the two checks below: computed colours as [r, g, b, a] (rgb() or color(srgb ...); anything else is unknown)
  const rgba = c => { let m = /^rgba?\(([^)]+)\)$/.exec(c || ""); if (m) { const v = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1]; }
    m = /^color\(srgb ([^)]+)\)$/.exec(c || ""); if (m) { const v = m[1].split(/[\s\/]+/).filter(Boolean).map(Number); return [v[0] * 255, v[1] * 255, v[2] * 255, v.length > 3 ? v[3] : 1]; } return null; };
  const over = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const lum = c => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const behind = e => { const stack = []; for (let n = e; n; n = n.parentElement) { const s = S(n);
      if (s.backgroundImage && s.backgroundImage !== "none") return null; const c = rgba(s.backgroundColor); if (!c) return null;
      if (c[3] > 0) { stack.push(c); if (c[3] >= 1) break; } }
    return stack.reverse().reduce((base, c) => over(c, base), [255, 255, 255, 1]); };

  // rule 12 "decide; one primary action": filled, coloured buttons with words on the first screen, outside the navigation (a bar of numbers is a chart)
  // a fill holds real colour: chroma (largest channel minus smallest, 0 to 1) of at least 0.2, then HSL saturation over
  // 0.45 (below); a near-white tint (cream #faf6ee: saturation 0.55, chroma 0.05) is a surface, not a fill
  const hue = s => { const c = rgba(clear(s.backgroundColor) ? ((s.backgroundImage || "").match(/rgba?\([^)]+\)|color\(srgb [^)]+\)/) || [])[0] : s.backgroundColor); if (!c || c[3] < 0.6) return 0;
    const mx = Math.max(...c.slice(0, 3)) / 255, mn = Math.min(...c.slice(0, 3)) / 255, l = (mx + mn) / 2;
    const chroma = (Math.max(...c.slice(0, 3)) - Math.min(...c.slice(0, 3))) / 255; return chroma < 0.2 ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)); };
  const primaries = vis.filter(e => e.matches("a[href],button,[role=button],input[type=submit]") && !e.closest("nav,aside,[role=navigation],[data-uihub-exempt]")
    && !e.matches("[aria-pressed=true],[aria-selected=true],[aria-current]") && /\p{L}/u.test(full(e))).filter(e => { const r = e.getBoundingClientRect();
      return r.top < innerHeight && r.bottom > 0 && r.height >= 28 && r.width >= 60 && (hue(S(e)) > 0.45 || e.matches('.k-btn[data-kind="primary"]')); });  // the kit's main button is ink, not a colour

  // craft floor: targets at least 24 px, 44 px on a phone; links inside running text are exempt (WCAG 2.5.8)
  const MIN = innerWidth <= 500 ? 44 : 24;
  const small = vis.filter(e => e.matches("a[href],button,select,textarea,input:not([type=hidden]):not([type=checkbox]):not([type=radio]),[role=button],[role=tab],[role=link],[role=menuitem]")
    && !e.closest("[data-uihub-exempt]") && !e.matches(":disabled")).filter(e => { const r = e.getBoundingClientRect(); if (r.bottom <= 0 || r.right <= 0 || (r.width <= 1 && r.height <= 1)) return false;  // off the screen, or a skip link that shows itself when it is reached by keyboard
      const p = e.parentElement; if (e.tagName === "A" && S(e).display === "inline" && p && full(p).length > full(e).length + 3) return false;
      return Math.min(r.width, r.height) < MIN - 0.5; });

  // craft floor: text contrast 4.5:1, 3:1 for large text (24 px, or 18.66 px bold); text over a picture or gradient is counted as unknown
  const faint = []; let unknown = 0;
  for (const e of vis) { if (e.closest("[data-uihub-exempt],:disabled,[aria-disabled=true],[aria-hidden=true]") || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = S(e), fg = rgba(s.color), bg = behind(e); if (!fg || !bg) { unknown++; continue; }
    const size = px(s.fontSize), big = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700), need = big ? 3 : 4.5, got = ratio(over(fg, bg), bg);
    if (got < need) faint.push([e, got, need]); }

  // Publishing feedback uses selectors, never page copy or image URLs (which can contain keys).
  const words = [document.body, ...vis].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
    && !e.closest("code,pre,kbd,samp,script,style,[aria-hidden=true],[data-uihub-exempt]") && (!e.checkVisibility || e.checkVisibility({ opacityProperty: true, visibilityProperty: true })));
  const tiny = words.find(e => !e.closest("sup,sub") && px(S(e).fontSize) > 0 && px(S(e).fontSize) < 12);
  const filler = words.find(e => /\blorem ipsum\b|^(?:your (?:headline|company name|title) here|insert (?:text|title) here)$/i.test(full(e)));
  const plain = words.find(e => /^(?:"?Times New Roman"?|Times)$/i.test(S(e).fontFamily)
    || (e.matches("a[href]") && S(e).color === "rgb(0, 0, 238)" && S(e).textDecorationLine === "underline"));
  const empty = !(document.body.innerText ?? document.body.textContent).trim() && ![...document.querySelectorAll("img,video,canvas,svg,iframe,input,button,textarea,select")].some(shown)
    && ![document.body, ...vis].some(e => S(e).backgroundImage !== "none" || e.shadowRoot);
  const image = broken.find(e => e.currentSrc && !e.closest("[data-uihub-exempt]"));
  const clickable = pointer.find(e => e.onclick);
  const online = {
    empty, layoutWidth, tiny: tiny && [where(tiny) || "body", px(S(tiny).fontSize)],
    filler: filler && (where(filler) || "body"), plain: plain && (where(plain) || "body"),
    image: image && where(image), clickable: clickable && where(clickable),
    faint: faint.length ? [where(faint[0][0]), +faint[0][1].toFixed(2), faint[0][2]] : null,
    spill: spill.length ? where(spill[0]) : null,
  };

  return JSON.stringify({
    online, url: location.href, title: document.title, heading, viewport: [innerWidth, innerHeight], elements: vis.length, bands: bands.length, auth,
    not_found: { n: notFound ? 1 : 0, status, expect: expect || null, expected, signals: nfSignals,
      samples: notFound ? [expect ? `expected "${expect}" in the heading or title; saw ${said.map(t => `"${t.slice(0, 60)}"`).join(", ") || "neither"}`
        : `looks like a not-found page (${nfSignals.join(", ")}); pass the words the real page's heading holds to check it on purpose`] : [] },
    box_in_box: { n: nested.length, samples: sample(nested, ([b, p]) => `${where(b)}  in  ${where(p)}`) },
    type_sizes: { n: typeBands.length, samples: typeBands.slice(0, 5).map(b => `${b.band} "${b.head}": ${b.sizes.join(", ")} px`) },
    emoji: { n: emoji.length, samples: sample(emoji, ([c, e]) => `${c} in ${where(e)} "${text(e).slice(0, 30)}"`) },
    accent: { n: accent.length, samples: sample(accent, e => `${where(e)} "${text(e).slice(0, 30)}"`) },
    inline_colours: { n: inline.length, samples: sample(inline, e => `${where(e)}: ${(e.getAttribute("style") || "").slice(0, 60)}`) },
    pointer_no_role: { n: pointer.length, samples: sample(pointer, e => `${where(e)} "${text(e).slice(0, 30)}"`) },
    motion: { animated: animated.length, reduced_rules: reducedRules, unreadable_sheets: unreadable, samples: sample(animated, e => `${where(e)}: ${S(e).animationName}`) },
    empty_tall: { n: tall.length, samples: sample(tall, ([t, e, h, lh]) => `"${t}" in ${where(e)}: ${h} px tall, a line is ${lh}`) },
    broken_images: { n: broken.length, samples: sample(broken, i => i.getAttribute("src")) },
    no_shell: { n: shell ? 0 : 1, samples: shell ? [] : ["no .k-app, .k-topapp or [data-kit-shell] on the page"] },
    sideways_scroll: { n: wide > 1 ? 1 : 0, samples: wide > 1 ? [`${root.scrollWidth} px wide in a ${layoutWidth} px window`, ...sample(spill, e => `${where(e)} ends at ${Math.round(e.getBoundingClientRect().right)} px`)] : [] },
    endless_page: { n: screens > 6 ? 1 : 0, screens: Math.round(screens * 10) / 10, samples: [`${Math.round(tallest)} px tall: ${(Math.round(screens * 10) / 10)} screens`] },
    card_pile: { n: piles.length, samples: sample(piles, ([p, n, c]) => `${where(p)}: ${n} cards in ${c} columns`) },
    primary_actions: { n: primaries.length > 1 ? primaries.length : 0, samples: sample(primaries, e => `${where(e)} "${text(e).slice(0, 30)}"`) },
    small_targets: { n: small.length, min: MIN, samples: sample(small, e => { const r = e.getBoundingClientRect(); return `${where(e)} "${text(e).slice(0, 24)}": ${Math.round(r.width)}x${Math.round(r.height)}`; }) },
    low_contrast: { n: faint.length, unknown, samples: sample(faint, ([e, got, need]) => `${where(e)} "${text(e).slice(0, 24)}": ${got.toFixed(2)}:1, needs ${need}:1`) },
    palette: palette.size,
  });
})()
