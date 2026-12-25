export const HSO_THEME_LAYOUT_STYLES = String.raw`/* Structural design-language compositions. This module never alters supplied page artwork. */
body.dashboard-page[data-hso-theme] .dashboard-shell{display:grid!important;grid-template-columns:208px minmax(0,1fr);grid-template-rows:72px minmax(0,1fr);align-items:start;gap:clamp(22px,3vw,42px) clamp(22px,3.4vw,54px);width:min(1500px,100%);min-height:100dvh;margin:0 auto;padding:clamp(18px,2.6vw,38px) clamp(18px,3vw,46px)}
body.dashboard-page[data-hso-theme] .dashboard-topbar{grid-column:2;grid-row:1;width:100%;max-width:none;height:72px;min-height:72px;flex:initial;margin:0;padding-inline:20px}
body.dashboard-page[data-hso-theme] .dashboard-primary-nav{grid-column:1;grid-row:1/span 2;position:sticky;top:20px;align-self:stretch;display:flex;flex-direction:column;gap:7px;min-width:0;min-height:calc(100dvh - 2 * clamp(18px,2.6vw,38px));padding:14px 11px;border:1px solid var(--hso-theme-border,rgba(220,232,250,.16));border-radius:22px;background:var(--hso-theme-surface,rgba(14,24,42,.72));box-shadow:var(--hso-theme-shadow,0 14px 36px rgba(0,0,0,.2))}
body.dashboard-page[data-hso-theme] .dashboard-nav-item{position:relative;display:flex;align-items:center;gap:12px;width:100%;min-width:0;min-height:48px;padding:0 13px;border:1px solid transparent;border-radius:13px;background:transparent;color:var(--hso-theme-muted,#b8c2d2);font-family:inherit;font-size:13px;font-weight:600;line-height:1.2;text-align:left;text-decoration:none;cursor:pointer;transition:background .2s ease,color .2s ease,border-color .2s ease,transform .2s ease,box-shadow .2s ease}
body.dashboard-page[data-hso-theme] .dashboard-nav-item:hover{border-color:var(--hso-theme-border,rgba(220,232,250,.16));background:rgba(255,255,255,.075);color:var(--hso-theme-text,#f4f7fc)}
body.dashboard-page[data-hso-theme] .dashboard-nav-item[aria-current="page"]{border-color:var(--hso-theme-border,rgba(220,232,250,.16));background:color-mix(in srgb,var(--hso-theme-accent,#9fc4ff) 14%,transparent);color:var(--hso-theme-text,#f4f7fc)}
body.dashboard-page[data-hso-theme] .dashboard-nav-item:focus-visible{outline:3px solid var(--hso-theme-accent-strong,#d5e7ff);outline-offset:3px}
body.dashboard-page[data-hso-theme] .dashboard-nav-index{display:inline-grid;place-items:center;flex:0 0 25px;width:25px;height:25px;border:1px solid var(--hso-theme-border,rgba(220,232,250,.16));border-radius:8px;color:var(--hso-theme-muted,#b8c2d2);font:700 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace}
body.dashboard-page[data-hso-theme] .dashboard-main{grid-column:2;grid-row:2;align-self:start;width:100%;max-width:1120px;margin:0;padding:0}
body.dashboard-page[data-hso-theme] .dashboard-heading{width:100%;max-width:920px;margin:0;text-align:left}
body.dashboard-page[data-hso-theme] .dashboard-heading-eyebrow{display:block;margin:0 0 12px;color:var(--hso-theme-muted,#b8c2d2);font-size:10px;font-weight:750;letter-spacing:.16em;line-height:1.3}
body.dashboard-page[data-hso-theme] .dashboard-heading h1{max-width:900px;margin:0;color:var(--hso-theme-text,#f4f7fc);font-size:clamp(2.2rem,4.2vw,4.5rem);font-weight:660;letter-spacing:-.055em;line-height:1.02;text-align:left;text-wrap:balance;text-shadow:none}
body.dashboard-page[data-hso-theme] .dashboard-heading-description{max-width:600px;margin:16px 0 0;color:var(--hso-theme-muted,#b8c2d2);font-size:14px;line-height:1.65}
body.dashboard-page[data-hso-theme] .dashboard-widgets{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;margin-top:clamp(34px,5vh,58px)}
body.dashboard-page[data-hso-theme] .dashboard-onboarding-card{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(210px,.65fr);align-items:center;gap:clamp(22px,4vw,54px);min-height:260px;padding:clamp(24px,3.5vw,42px)}
body.dashboard-page[data-hso-theme] .dashboard-onboarding-card[hidden]{display:none!important}
body.dashboard-page[data-hso-theme] .dashboard-onboarding-copy{min-width:0;max-width:620px}
body.dashboard-page[data-hso-theme] .dashboard-onboarding-title{margin:9px 0 11px;color:var(--hso-theme-text,#f4f7fc);font-size:clamp(1.55rem,2.4vw,2.15rem);font-weight:680;letter-spacing:-.045em;line-height:1.12}
body.dashboard-page[data-hso-theme] .dashboard-onboarding-copy p{max-width:570px;margin:0;color:var(--hso-theme-muted,#b8c2d2);font-size:13px;line-height:1.75}
body.dashboard-page[data-hso-theme] .dashboard-setup-button{width:auto;min-width:172px;min-height:46px;margin-top:22px;padding-inline:18px}
body.dashboard-page[data-hso-theme] .dashboard-onboarding-steps{display:grid;gap:0;min-width:0;border-left:1px solid var(--hso-theme-border,rgba(220,232,250,.16))}
body.dashboard-page[data-hso-theme] .dashboard-onboarding-steps>div{display:grid;grid-template-columns:40px minmax(0,1fr);column-gap:12px;align-items:center;padding:16px 0 16px 22px}
body.dashboard-page[data-hso-theme] .dashboard-onboarding-steps>div+div{border-top:1px solid var(--hso-theme-border,rgba(220,232,250,.16))}
body.dashboard-page[data-hso-theme] .dashboard-onboarding-steps span{grid-row:span 2;color:var(--hso-theme-accent,#9fc4ff);font:750 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace}
body.dashboard-page[data-hso-theme] .dashboard-onboarding-steps strong{color:var(--hso-theme-text,#f4f7fc);font-size:13px;font-weight:700}
body.dashboard-page[data-hso-theme] .dashboard-onboarding-steps small{margin-top:4px;color:var(--hso-theme-muted,#b8c2d2);font-size:11px;line-height:1.4}
body.dashboard-page[data-hso-theme] .account-modal{max-width:min(1080px,calc(100vw - 32px))}
body.dashboard-page[data-hso-theme] .account-modal-nav{min-width:196px}
body.dashboard-page[data-hso-theme] .account-detail-card{backdrop-filter:none;-webkit-backdrop-filter:none}
@media(max-width:900px){
 body.dashboard-page[data-hso-theme] .dashboard-shell{grid-template-columns:minmax(0,1fr);grid-template-rows:64px auto minmax(0,1fr);gap:17px;padding:calc(12px + env(safe-area-inset-top)) clamp(14px,3vw,24px) calc(18px + env(safe-area-inset-bottom))}
 body.dashboard-page[data-hso-theme] .dashboard-topbar{grid-column:1;grid-row:1;height:64px;min-height:64px}
 body.dashboard-page[data-hso-theme] .dashboard-primary-nav{grid-column:1;grid-row:2;position:static;min-height:0;flex-direction:row;align-items:center;justify-content:flex-start;gap:7px;width:100%;padding:7px;overflow-x:auto;overscroll-behavior-x:contain}
 body.dashboard-page[data-hso-theme] .dashboard-nav-item{flex:0 0 auto;width:auto;min-width:0;min-height:42px;padding:0 13px;white-space:nowrap}
 body.dashboard-page[data-hso-theme] .dashboard-main{grid-column:1;grid-row:3;width:100%;padding:0}
 body.dashboard-page[data-hso-theme] .dashboard-heading h1{font-size:clamp(2rem,7vw,3.5rem)}
 body.dashboard-page[data-hso-theme] .dashboard-widgets{margin-top:30px}
 body.dashboard-page[data-hso-theme] .dashboard-onboarding-card{grid-template-columns:minmax(0,1fr) minmax(170px,.65fr)}
 body.dashboard-page[data-hso-theme] .account-modal-nav{min-width:0}
}
@media(max-width:620px){
 body.dashboard-page[data-hso-theme] .dashboard-shell{gap:13px;padding-inline:12px}
 body.dashboard-page[data-hso-theme] .dashboard-topbar{border-radius:16px;padding-inline:12px}
 body.dashboard-page[data-hso-theme] .dashboard-primary-nav{border-radius:16px}
 body.dashboard-page[data-hso-theme] .dashboard-nav-index{display:none}
 body.dashboard-page[data-hso-theme] .dashboard-nav-item{min-height:40px;padding-inline:12px;font-size:12px}
 body.dashboard-page[data-hso-theme] .dashboard-heading-eyebrow{margin-bottom:9px;font-size:9px}
 body.dashboard-page[data-hso-theme] .dashboard-heading h1{font-size:clamp(1.9rem,9vw,2.8rem)}
 body.dashboard-page[data-hso-theme] .dashboard-heading-description{margin-top:11px;font-size:12px}
 body.dashboard-page[data-hso-theme] .dashboard-onboarding-card{grid-template-columns:minmax(0,1fr);gap:22px;padding:21px}
 body.dashboard-page[data-hso-theme] .dashboard-onboarding-steps{grid-template-columns:repeat(2,minmax(0,1fr));border-left:0;border-top:1px solid var(--hso-theme-border)}
 body.dashboard-page[data-hso-theme] .dashboard-onboarding-steps>div{padding:14px 8px 4px 0}
 body.dashboard-page[data-hso-theme] .dashboard-onboarding-steps>div+div{border-top:0;border-left:1px solid var(--hso-theme-border);padding-left:14px}
 body.dashboard-page[data-hso-theme] .account-modal-body{display:flex;flex-direction:column}
 body.dashboard-page[data-hso-theme] .account-modal-nav{width:100%;min-width:0;flex-direction:row;gap:6px;overflow-x:auto}
 body.dashboard-page[data-hso-theme] .account-tab{min-width:max-content}
 body.dashboard-page[data-hso-theme] .account-modal-content{padding:18px 14px 22px}
 body.dashboard-page[data-hso-theme] .account-security-grid{grid-template-columns:minmax(0,1fr)}
 body.dashboard-page[data-hso-theme] .jupiter-connection-form{grid-template-columns:minmax(0,1fr)}
}
@media(max-width:360px){
 body.dashboard-page[data-hso-theme] .dashboard-nav-item{padding-inline:10px;font-size:11px}
 body.dashboard-page[data-hso-theme] .dashboard-onboarding-card{padding:17px}
 body.dashboard-page[data-hso-theme] .account-modal{max-width:calc(100vw - 12px)}
}

/* Liquid Glass: Mac-like split view. Glass stays on the functional navigation layer. */
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-primary-nav{border-color:rgba(226,239,255,.24);background:linear-gradient(145deg,rgba(255,255,255,.14),rgba(255,255,255,.035));backdrop-filter:blur(26px) saturate(175%);-webkit-backdrop-filter:blur(26px) saturate(175%);box-shadow:0 18px 44px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.2)}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-nav-item[aria-current="page"]{background:rgba(255,255,255,.16);border-color:rgba(255,255,255,.25);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.2)}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-card,body.dashboard-page[data-hso-theme="liquid-glass"] .account-detail-card{backdrop-filter:none;-webkit-backdrop-filter:none}

/* Material 3: a real vertical navigation rail and spacious tonal content. */
body.dashboard-page[data-hso-theme="material-3"] .dashboard-shell{grid-template-columns:96px minmax(0,1fr);gap:28px}
body.dashboard-page[data-hso-theme="material-3"] .dashboard-primary-nav{align-items:center;padding:18px 8px;border:0;border-radius:0;background:transparent;box-shadow:none}
body.dashboard-page[data-hso-theme="material-3"] .dashboard-nav-item{flex-direction:column;justify-content:center;gap:7px;min-height:72px;padding:8px 5px;border-radius:18px;font-size:11px;text-align:center}
body.dashboard-page[data-hso-theme="material-3"] .dashboard-nav-index{width:38px;height:28px;flex-basis:28px;border:0;border-radius:999px;background:transparent;color:var(--hso-theme-muted)}
body.dashboard-page[data-hso-theme="material-3"] .dashboard-nav-item[aria-current="page"]{background:#51466f;color:#f4edff;border-color:transparent}
body.dashboard-page[data-hso-theme="material-3"] .dashboard-nav-item[aria-current="page"] .dashboard-nav-index{background:#d0bcff;color:#30204f}
body.dashboard-page[data-hso-theme="material-3"] .dashboard-topbar{border-radius:28px;background:#24253a;box-shadow:0 2px 6px rgba(0,0,0,.2)}
body.dashboard-page[data-hso-theme="material-3"] .dashboard-card{border-radius:28px;box-shadow:0 2px 8px rgba(0,0,0,.18)}
body.dashboard-page[data-hso-theme="material-3"] .account-modal-body{display:flex;flex-direction:column}
body.dashboard-page[data-hso-theme="material-3"] .account-modal-nav{order:0;min-width:0;flex-direction:row;gap:8px;padding:12px 24px;border-right:0;border-bottom:1px solid var(--hso-theme-border);background:transparent;box-shadow:none}
body.dashboard-page[data-hso-theme="material-3"] .account-tab{width:auto;min-height:48px;border-radius:999px;padding:0 18px}
body.dashboard-page[data-hso-theme="material-3"] .account-modal-content{order:1;padding:28px 32px}

/* Frutiger Aero: centered horizontal bubble navigation and a wide, luminous composition. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-shell{grid-template-columns:minmax(0,1fr);grid-template-rows:72px auto minmax(0,1fr);gap:18px}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-topbar{grid-column:1;grid-row:1}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-primary-nav{grid-column:1;grid-row:2;position:static;min-height:0;width:max-content;max-width:100%;flex-direction:row;justify-content:center;justify-self:center;gap:10px;padding:8px;border:1px solid rgba(192,246,255,.48);border-radius:999px;background:linear-gradient(180deg,rgba(218,250,255,.26),rgba(26,129,183,.16));box-shadow:0 12px 32px rgba(0,57,104,.18),inset 0 1px 0 rgba(255,255,255,.62);backdrop-filter:blur(14px) saturate(160%);-webkit-backdrop-filter:blur(14px) saturate(160%)}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-nav-item{width:auto;min-width:126px;min-height:48px;justify-content:center;border:1px solid rgba(202,249,255,.3);border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(33,153,205,.16));color:#eaffff;box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 3px 9px rgba(0,70,116,.14)}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-nav-index{display:none}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-nav-item[aria-current="page"]{background:linear-gradient(180deg,#f4ffff,#a5edff 46%,#42b6e4);border-color:#fff;color:#07507b;box-shadow:0 5px 12px rgba(0,67,113,.2),inset 0 1px 0 #fff}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-main{grid-column:1;grid-row:3;width:min(1120px,100%);justify-self:center}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-heading{text-align:center;margin-inline:auto}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-heading h1{text-align:center;color:#edfbff}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-heading-description{margin-inline:auto;color:#c5effb}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-onboarding-card{border:1px solid rgba(210,249,255,.58);border-radius:32px;background:linear-gradient(145deg,rgba(195,245,255,.24),rgba(18,126,182,.22) 42%,rgba(4,57,104,.76));box-shadow:0 22px 46px rgba(0,63,120,.28),inset 1px 1px 2px rgba(255,255,255,.78),inset 0 -3px 7px rgba(0,63,112,.22)}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-onboarding-copy p{color:#d1f1fa}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-onboarding-steps{border-color:rgba(200,244,255,.35)}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-onboarding-steps strong{color:#f3fdff}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-onboarding-steps small{color:#c5eaf5}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-body{display:flex;flex-direction:column}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-nav{order:0;min-width:0;flex-direction:row;justify-content:center;border-right:0;border-bottom:1px solid rgba(210,248,255,.32);background:transparent;box-shadow:none}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-tab{border-radius:999px}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-content{order:1}

/* Y2K: editorial scale, iridescent chrome dock, and asymmetric content blocks. */
body.dashboard-page[data-hso-theme="y2k"] .dashboard-shell{grid-template-columns:minmax(0,1fr);grid-template-rows:72px minmax(0,1fr) auto;gap:22px;width:min(1380px,100%);padding-bottom:26px}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-topbar{grid-column:1;grid-row:1;border-radius:18px}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-main{grid-column:1;grid-row:2;width:min(1060px,100%);justify-self:center}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-heading h1{font-size:clamp(3rem,7.4vw,6.4rem);font-weight:800;letter-spacing:-.075em;line-height:.92;background:linear-gradient(180deg,#fff 0%,#eef0ff 28%,#929bbd 48%,#f8e7ff 63%,#8e9ab7 100%);color:transparent;background-clip:text;-webkit-background-clip:text;text-shadow:0 1px 0 rgba(255,255,255,.28),0 8px 30px rgba(5,7,24,.34)}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-heading-eyebrow{letter-spacing:.22em;color:#e8d9ff}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-heading-description{color:#ded8ee}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-primary-nav{grid-column:1;grid-row:3;position:sticky;bottom:16px;top:auto;align-self:end;justify-self:center;flex-direction:row;justify-content:center;min-height:0;width:max-content;max-width:100%;border:1px solid rgba(244,237,255,.6);border-radius:20px;padding:9px;background:linear-gradient(135deg,#e9e8f5,#68708e 32%,#262a43 52%,#c5c5dc 72%,#555b79);box-shadow:0 14px 32px rgba(4,5,24,.44),inset 0 1px 1px #fff,inset 0 -2px 4px rgba(0,0,0,.38)}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-nav-item{min-height:46px;width:auto;padding:0 20px;border:1px solid rgba(255,255,255,.28);border-radius:12px;background:linear-gradient(145deg,rgba(255,255,255,.18),rgba(18,21,43,.58));color:#fff;letter-spacing:.015em;text-shadow:0 1px 4px rgba(0,0,0,.36)}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-nav-index{display:none}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-nav-item[aria-current="page"]{border-color:#fff;background:linear-gradient(180deg,#fff,#dddff1 30%,#737a9a 52%,#eeeafa 74%,#7b82a2);color:#252943;text-shadow:none}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-onboarding-card{border-radius:22px;background:linear-gradient(135deg,#36384f,#20243d 46%,#626985 54%,#22253a 72%);box-shadow:0 18px 48px rgba(0,0,0,.38),inset 0 1px 1px rgba(255,255,255,.74),inset 0 -3px 8px rgba(0,0,0,.4)}
body.dashboard-page[data-hso-theme="y2k"] .account-modal-body{display:flex;flex-direction:column}
body.dashboard-page[data-hso-theme="y2k"] .account-modal-nav{order:2;min-width:0;flex-direction:row;border:0;border-top:1px solid rgba(240,230,255,.24);background:linear-gradient(90deg,rgba(255,255,255,.08),rgba(100,105,142,.18))}
body.dashboard-page[data-hso-theme="y2k"] .account-modal-content{order:1}

/* Aqua: classic Mac titlebar and brushed-metal command strip. */
body.dashboard-page[data-hso-theme="aqua"] .dashboard-shell{grid-template-columns:minmax(0,1fr);grid-template-rows:72px auto minmax(0,1fr);gap:14px;width:min(1320px,100%)}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-topbar{grid-column:1;grid-row:1;border-radius:12px;background:repeating-linear-gradient(180deg,rgba(255,255,255,.13) 0 1px,transparent 1px 3px),linear-gradient(180deg,#bfeaff,#6cb7e4 18%,#2b7db6 48%,#15558d 52%,#2d85bd 76%,#154b7b);box-shadow:0 5px 18px rgba(0,26,68,.35),inset 0 1px 1px #fff,inset 0 -2px 4px rgba(0,28,62,.4)}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-primary-nav{grid-column:1;grid-row:2;position:static;min-height:0;flex-direction:row;padding:6px;border:1px solid rgba(222,242,255,.48);border-radius:9px;background:repeating-linear-gradient(180deg,rgba(255,255,255,.3) 0 1px,transparent 1px 3px),linear-gradient(180deg,#e4f5ff,#97bad2 48%,#6e9ab9 52%,#d3e6f4);box-shadow:0 3px 8px rgba(0,25,64,.28),inset 0 1px 1px #fff}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-nav-item{width:auto;min-height:40px;padding:0 18px;border:1px solid transparent;border-radius:8px;color:#143b5d;font-size:12px;text-shadow:0 1px 0 rgba(255,255,255,.8)}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-nav-index{display:none}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-nav-item[aria-current="page"]{border-color:#fff;background:linear-gradient(180deg,#fff,#d8f2ff 20%,#88c9ef 50%,#2e88c8 52%,#1267a8);color:#fff;text-shadow:0 1px 2px rgba(0,30,72,.6);box-shadow:0 2px 5px rgba(0,26,64,.28),inset 0 1px #fff}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-main{grid-column:1;grid-row:3;width:min(1120px,100%);justify-self:center}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-heading h1{font-family:Lucida Grande,Tahoma,sans-serif;font-size:clamp(2.5rem,5vw,4.8rem);letter-spacing:-.06em}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-onboarding-card{border-radius:16px;border:1px solid rgba(215,243,255,.65);background:linear-gradient(180deg,rgba(182,226,250,.34),rgba(36,102,153,.24) 22%,rgba(6,49,90,.72));box-shadow:0 12px 30px rgba(0,26,64,.35),inset 0 1px 1px #fff,inset 0 -2px 4px rgba(0,20,54,.45)}
body.dashboard-page[data-hso-theme="aqua"] .account-modal-header{background:repeating-linear-gradient(180deg,rgba(255,255,255,.12) 0 1px,transparent 1px 3px),linear-gradient(180deg,#d9f0ff,#7eb5d9 52%,#397caf);border-bottom:1px solid #e8f8ff}
body.dashboard-page[data-hso-theme="aqua"] .account-modal-title{color:#083b67;text-shadow:0 1px #fff}
body.dashboard-page[data-hso-theme="aqua"] .account-modal-body{display:flex;flex-direction:column}
body.dashboard-page[data-hso-theme="aqua"] .account-modal-nav{order:0;min-width:0;flex-direction:row;padding:8px 12px;border-right:0;border-bottom:1px solid rgba(225,245,255,.35);background:linear-gradient(180deg,#83b9db,#285f8e)}
body.dashboard-page[data-hso-theme="aqua"] .account-modal-content{order:1}

/* Material 3 Glass: leading pill rail and glass tonal states; content keeps its own hierarchy. */
body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-shell{grid-template-columns:120px minmax(0,1fr);gap:30px}
body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-primary-nav{padding:16px 8px;border:1px solid rgba(222,232,255,.26);border-radius:30px;background:linear-gradient(145deg,rgba(221,230,255,.2),rgba(80,96,143,.12));backdrop-filter:blur(18px) saturate(155%);-webkit-backdrop-filter:blur(18px) saturate(155%)}
body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-nav-item{flex-direction:column;justify-content:center;gap:7px;padding:10px 5px;min-height:74px;border-radius:22px;font-size:11px;text-align:center}
body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-nav-index{border:0;background:rgba(220,230,255,.09);border-radius:12px;width:38px;height:28px;flex-basis:28px}
body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-nav-item[aria-current="page"]{border-color:rgba(255,255,255,.42);background:linear-gradient(135deg,rgba(235,225,255,.34),rgba(145,132,201,.22));box-shadow:inset 1px 1px 1px rgba(255,255,255,.4),0 5px 16px rgba(4,12,32,.15)}
body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-onboarding-card{border-radius:30px;border-color:rgba(231,220,255,.4);background:linear-gradient(145deg,rgba(89,81,128,.52),rgba(26,30,59,.8));backdrop-filter:blur(18px) saturate(155%);-webkit-backdrop-filter:blur(18px) saturate(155%)}
body.dashboard-page[data-hso-theme="material-3-glass"] .account-modal-nav{min-width:210px;background:rgba(236,226,255,.035)}
body.dashboard-page[data-hso-theme="material-3-glass"] .account-tab{border-radius:999px}

/* Fluent: a Windows navigation pane over a calm, opaque Mica-like foundation. */
body.dashboard-page[data-hso-theme="fluent"] .dashboard-shell{grid-template-columns:230px minmax(0,1fr);gap:28px}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-primary-nav{padding:12px 8px;border:0;border-radius:8px;background:color-mix(in srgb,var(--hso-background-color,#0e1729) 82%,#8796aa 18%);box-shadow:none}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-nav-item{min-height:44px;border-radius:6px;padding-inline:14px;font-weight:600}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-nav-index{border:0;border-radius:3px;background:rgba(255,255,255,.045)}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-nav-item[aria-current="page"]{border-color:transparent;border-left:3px solid #80b9ff;border-radius:4px;background:rgba(128,185,255,.13);color:#f1f5fb}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-topbar{border-radius:8px;background:color-mix(in srgb,var(--hso-background-color,#0e1729) 78%,#8194ae 22%);backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 2px 8px rgba(0,0,0,.16)}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-card,body.dashboard-page[data-hso-theme="fluent"] .account-detail-card{border-radius:8px;box-shadow:0 2px 6px rgba(0,0,0,.12)}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-details{border-radius:8px;background:rgba(23,37,57,.82);backdrop-filter:blur(26px) saturate(145%);-webkit-backdrop-filter:blur(26px) saturate(145%)}
body.dashboard-page[data-hso-theme="fluent"] .account-modal-body{grid-template-columns:190px minmax(0,1fr)}
body.dashboard-page[data-hso-theme="fluent"] .account-modal-nav{background:rgba(255,255,255,.025);box-shadow:none}
body.dashboard-page[data-hso-theme="fluent"] .account-tab{border-radius:5px}
body.dashboard-page[data-hso-theme="fluent"] .account-tab[aria-selected="true"]{border-left:3px solid #80b9ff;border-radius:4px;background:rgba(128,185,255,.14);box-shadow:none}

/* Neumorphism: one shared color plane with real raised and inset affordances. */
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-shell{grid-template-columns:190px minmax(0,1fr);gap:30px}
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-primary-nav{padding:18px 12px;border:0;border-radius:24px;background:var(--hso-background-color,#0e1729);box-shadow:9px 9px 20px rgba(0,0,0,.28),-8px -8px 18px rgba(190,215,245,.075)}
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-nav-item{border:0;border-radius:14px;background:var(--hso-background-color,#0e1729);box-shadow:4px 4px 9px rgba(0,0,0,.28),-4px -4px 9px rgba(190,215,245,.07)}
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-nav-item[aria-current="page"]{box-shadow:inset 4px 4px 8px rgba(0,0,0,.3),inset -4px -4px 8px rgba(190,215,245,.07);background:var(--hso-background-color,#0e1729)}
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-nav-index{border:0;background:transparent}
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-onboarding-card{border:0;background:var(--hso-background-color,#0e1729);box-shadow:10px 10px 24px rgba(0,0,0,.34),-8px -8px 20px rgba(190,215,245,.075)}
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-onboarding-steps{border-color:rgba(220,235,255,.075)}
body.dashboard-page[data-hso-theme="neumorphism"] .account-modal-body{display:flex;flex-direction:column}
body.dashboard-page[data-hso-theme="neumorphism"] .account-modal-nav{order:0;min-width:0;flex-direction:row;border:0;background:transparent;box-shadow:none}
body.dashboard-page[data-hso-theme="neumorphism"] .account-tab{width:auto;min-height:44px;border:0;background:var(--hso-background-color,#0e1729);box-shadow:4px 4px 9px rgba(0,0,0,.25),-4px -4px 9px rgba(190,215,245,.07)}
body.dashboard-page[data-hso-theme="neumorphism"] .account-tab[aria-selected="true"]{box-shadow:inset 4px 4px 8px rgba(0,0,0,.3),inset -4px -4px 8px rgba(190,215,245,.07)}
body.dashboard-page[data-hso-theme="neumorphism"] .account-modal-content{order:1}

/* Minimal: editorial type grid, text-only destinations, and a quiet ruled canvas. */
body.dashboard-page[data-hso-theme="minimal"] .dashboard-shell{grid-template-columns:150px minmax(0,1fr);gap:clamp(34px,6vw,92px);padding-inline:clamp(22px,5vw,72px)}
body.dashboard-page[data-hso-theme="minimal"] .dashboard-topbar{border:0;border-bottom:1px solid rgba(255,255,255,.15);border-radius:0;background:transparent;box-shadow:none}
body.dashboard-page[data-hso-theme="minimal"] .dashboard-primary-nav{padding:4px 0;border:0;border-radius:0;background:transparent;box-shadow:none}
body.dashboard-page[data-hso-theme="minimal"] .dashboard-nav-item{min-height:40px;padding:0 0 0 12px;border:0;border-radius:0;background:transparent;font-size:12px}
body.dashboard-page[data-hso-theme="minimal"] .dashboard-nav-item[aria-current="page"]{border:0;border-left:2px solid #dce8f6;border-radius:0;background:transparent;color:#fff}
body.dashboard-page[data-hso-theme="minimal"] .dashboard-nav-index{display:none}
body.dashboard-page[data-hso-theme="minimal"] .dashboard-heading h1{font-weight:540;letter-spacing:-.065em}
body.dashboard-page[data-hso-theme="minimal"] .dashboard-onboarding-card{grid-template-columns:minmax(0,1fr) minmax(180px,.45fr);border:0;border-top:1px solid rgba(255,255,255,.18);border-radius:0;background:transparent;box-shadow:none;padding:28px 0}
body.dashboard-page[data-hso-theme="minimal"] .dashboard-onboarding-steps{border-left:1px solid rgba(255,255,255,.18)}
body.dashboard-page[data-hso-theme="minimal"] .account-modal{border-radius:12px;box-shadow:none}
body.dashboard-page[data-hso-theme="minimal"] .account-modal-body{display:flex;flex-direction:column}
body.dashboard-page[data-hso-theme="minimal"] .account-modal-nav{order:0;min-width:0;flex-direction:row;border:0;border-bottom:1px solid rgba(255,255,255,.14);background:transparent;box-shadow:none}
body.dashboard-page[data-hso-theme="minimal"] .account-tab{width:auto;min-height:44px;border:0;border-radius:0;background:transparent}
body.dashboard-page[data-hso-theme="minimal"] .account-tab[aria-selected="true"]{border:0;border-bottom:2px solid #dce8f6;background:transparent;color:#fff;box-shadow:none}
body.dashboard-page[data-hso-theme="minimal"] .account-modal-content{order:1}

/* Cyberpunk: compact operator rail, hard-edged frames and signal-color hierarchy. */
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-shell{grid-template-columns:210px minmax(0,1fr);gap:24px}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-primary-nav{padding:12px 9px;border:1px solid rgba(0,239,255,.4);border-radius:8px;background:linear-gradient(180deg,rgba(4,15,31,.95),rgba(22,10,35,.95));box-shadow:0 0 18px rgba(0,219,255,.09)}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-nav-item{min-height:46px;border:1px solid rgba(0,239,255,.12);border-radius:5px;font:650 11px/1.2 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-nav-index{border-color:rgba(0,239,255,.42);border-radius:3px;color:#00eaff}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-nav-item[aria-current="page"]{border-color:rgba(0,239,255,.62);background:linear-gradient(100deg,rgba(0,234,255,.18),rgba(255,0,191,.12));color:#f4feff;box-shadow:inset 3px 0 #00eaff,0 0 14px rgba(0,225,255,.12)}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-heading-eyebrow,body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-card-kicker{color:#00eaff;font:700 10px ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.18em}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-onboarding-card{border:1px solid rgba(0,239,255,.4);border-radius:8px;background:linear-gradient(135deg,rgba(8,20,39,.97),rgba(24,15,43,.96));box-shadow:0 0 0 1px rgba(0,235,255,.08),0 0 22px rgba(0,219,255,.1),0 14px 34px rgba(0,0,0,.36)}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-onboarding-steps{border-color:rgba(0,239,255,.25)}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-onboarding-steps span{color:#ff42d0}
body.dashboard-page[data-hso-theme="cyberpunk"] .account-modal-body{grid-template-columns:200px minmax(0,1fr)}
body.dashboard-page[data-hso-theme="cyberpunk"] .account-tab{font:650 11px ui-monospace,SFMono-Regular,Menlo,monospace;text-transform:uppercase;letter-spacing:.06em}
body.dashboard-page[data-hso-theme="cyberpunk"] .account-tab[aria-selected="true"]{box-shadow:inset 3px 0 #00eaff,0 0 16px rgba(0,225,255,.12)}

/* Retro Terminal: terminal header, command strip, monospace hierarchy and explicit states. */
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-shell{grid-template-columns:minmax(0,1fr);grid-template-rows:64px auto minmax(0,1fr);gap:16px;width:min(1320px,100%);padding:20px clamp(14px,2.4vw,32px)}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-topbar{grid-column:1;grid-row:1;width:100%;border:1px solid rgba(115,255,170,.46);border-radius:3px;background:#061b14;box-shadow:0 0 18px rgba(0,255,130,.07)}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-primary-nav{grid-column:1;grid-row:2;position:static;min-height:0;flex-direction:row;gap:0;padding:0;border:1px solid rgba(115,255,170,.38);border-radius:3px;background:#04170f;box-shadow:none}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-nav-item{width:auto;min-height:42px;padding:0 16px;border:0;border-right:1px solid rgba(115,255,170,.26);border-radius:0;font:600 11px ui-monospace,SFMono-Regular,Menlo,monospace;color:#87cda1;text-transform:uppercase;letter-spacing:.05em}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-nav-index{width:auto;height:auto;flex:0 0 auto;border:0;color:#66ff9f}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-nav-item[aria-current="page"]{background:rgba(46,255,135,.13);color:#c5ffd9;box-shadow:inset 0 -2px #66ff9f}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-main{grid-column:1;grid-row:3;width:100%;max-width:none}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-heading-eyebrow{font:600 10px ui-monospace,SFMono-Regular,Menlo,monospace;color:#66ff9f;letter-spacing:.1em}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-heading h1{font:650 clamp(1.6rem,4vw,3rem)/1.15 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:-.035em}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-onboarding-card{border:1px solid rgba(115,255,170,.44);border-radius:3px;background:#061b14;box-shadow:0 0 18px rgba(0,255,130,.07)}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-onboarding-steps{border-color:rgba(115,255,170,.32)}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-onboarding-steps>div+div{border-color:rgba(115,255,170,.25)}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-onboarding-steps span{color:#66ff9f}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-onboarding-steps strong{color:#c5ffd9}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-onboarding-steps small{color:#87cda1}
body.dashboard-page[data-hso-theme="retro-terminal"] .account-modal-body{display:flex;flex-direction:column}
body.dashboard-page[data-hso-theme="retro-terminal"] .account-modal-nav{order:0;min-width:0;flex-direction:row;border-right:0;border-bottom:1px solid rgba(115,255,170,.35);background:#04170f}
body.dashboard-page[data-hso-theme="retro-terminal"] .account-modal-content{order:1}
body.dashboard-page[data-hso-theme="retro-terminal"] .account-tab{border-radius:0;font:600 11px ui-monospace,SFMono-Regular,Menlo,monospace;text-transform:uppercase}
body.dashboard-page[data-hso-theme="retro-terminal"] .account-tab[aria-selected="true"]{box-shadow:inset 0 -2px #66ff9f}

/* Compact: every desktop rail becomes a touch-friendly horizontal navigation. */
@media(max-width:900px){
 body.dashboard-page[data-hso-theme] .dashboard-shell{grid-template-columns:minmax(0,1fr);grid-template-rows:64px auto minmax(0,1fr);gap:17px;padding:calc(12px + env(safe-area-inset-top)) clamp(14px,3vw,24px) calc(18px + env(safe-area-inset-bottom))}
 body.dashboard-page[data-hso-theme] .dashboard-topbar{grid-column:1;grid-row:1;height:64px;min-height:64px}
 body.dashboard-page[data-hso-theme] .dashboard-primary-nav{grid-column:1;grid-row:2;position:static;min-height:0;flex-direction:row;align-items:center;justify-content:flex-start;gap:7px;width:100%;padding:7px;overflow-x:auto}
 body.dashboard-page[data-hso-theme] .dashboard-nav-item{flex:0 0 auto;width:auto;min-height:42px;padding:0 13px;white-space:nowrap}
 body.dashboard-page[data-hso-theme] .dashboard-main{grid-column:1;grid-row:3;width:100%;padding:0}
 body.dashboard-page[data-hso-theme="material-3"] .dashboard-primary-nav,
 body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-primary-nav,
 body.dashboard-page[data-hso-theme="fluent"] .dashboard-primary-nav,
 body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-primary-nav,
 body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-primary-nav{flex-direction:row;justify-content:flex-start}
 body.dashboard-page[data-hso-theme="material-3"] .dashboard-nav-item{flex:1;flex-direction:row;min-height:44px;gap:8px}
 body.dashboard-page[data-hso-theme="material-3"] .dashboard-nav-index{display:inline-grid;width:25px;height:25px;flex-basis:25px}
 body.dashboard-page[data-hso-theme="y2k"] .dashboard-primary-nav,
 body.dashboard-page[data-hso-theme="aqua"] .dashboard-primary-nav,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-primary-nav,
 body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-primary-nav{justify-self:stretch;width:100%;max-width:none}
}
@media(max-width:620px){
 body.dashboard-page[data-hso-theme] .dashboard-shell{gap:13px;padding-inline:12px}
 body.dashboard-page[data-hso-theme] .dashboard-topbar{border-radius:16px;padding-inline:12px}
 body.dashboard-page[data-hso-theme] .dashboard-primary-nav{border-radius:16px}
 body.dashboard-page[data-hso-theme] .dashboard-nav-index{display:none}
 body.dashboard-page[data-hso-theme] .dashboard-nav-item{min-height:40px;padding-inline:12px;font-size:12px}
 body.dashboard-page[data-hso-theme] .dashboard-heading-eyebrow{margin-bottom:9px;font-size:9px}
 body.dashboard-page[data-hso-theme] .dashboard-heading h1{font-size:clamp(1.9rem,9vw,2.8rem)}
 body.dashboard-page[data-hso-theme] .dashboard-heading-description{margin-top:11px;font-size:12px}
 body.dashboard-page[data-hso-theme] .dashboard-onboarding-card{grid-template-columns:minmax(0,1fr);gap:22px;padding:21px}
 body.dashboard-page[data-hso-theme] .dashboard-onboarding-steps{grid-template-columns:repeat(2,minmax(0,1fr));border-left:0;border-top:1px solid var(--hso-theme-border)}
 body.dashboard-page[data-hso-theme] .dashboard-onboarding-steps>div{padding:14px 8px 4px 0}
 body.dashboard-page[data-hso-theme] .dashboard-onboarding-steps>div+div{border-top:0;border-left:1px solid var(--hso-theme-border);padding-left:14px}
 body.dashboard-page[data-hso-theme] .account-modal-body{display:flex;flex-direction:column}
 body.dashboard-page[data-hso-theme] .account-modal-nav{width:100%;min-width:0;flex-direction:row;gap:6px;overflow-x:auto}
 body.dashboard-page[data-hso-theme] .account-tab{min-width:max-content}
 body.dashboard-page[data-hso-theme] .account-modal-content{padding:18px 14px 22px}
 body.dashboard-page[data-hso-theme] .account-security-grid{grid-template-columns:minmax(0,1fr)}
 body.dashboard-page[data-hso-theme] .jupiter-connection-form{grid-template-columns:minmax(0,1fr)}
}
@media(max-width:360px){body.dashboard-page[data-hso-theme] .dashboard-nav-item{padding-inline:10px;font-size:11px}body.dashboard-page[data-hso-theme] .dashboard-onboarding-card{padding:17px}body.dashboard-page[data-hso-theme] .account-modal{max-width:calc(100vw - 12px)}}
@media(prefers-reduced-transparency:reduce){
 body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-primary-nav,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-primary-nav,
 body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-primary-nav{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:var(--hso-theme-elevated)!important}
}
@media(prefers-contrast:more){body.dashboard-page[data-hso-theme] .dashboard-nav-item{border-width:2px}body.dashboard-page[data-hso-theme] .dashboard-nav-item[aria-current="page"]{outline:1px solid currentColor;outline-offset:2px}}
@media(prefers-reduced-motion:reduce){body.dashboard-page[data-hso-theme] .dashboard-nav-item,body.dashboard-page[data-hso-theme] .dashboard-setup-button{transition:none!important;transform:none!important}}
`;
