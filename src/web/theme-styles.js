export const HSO_THEME_REDESIGN_STYLES = String.raw`/* HSoCrack redesign: distinct style systems for all eleven appearance choices. */
body.dashboard-page[data-hso-theme]{
 --hso-theme-text:#f4f7fc;--hso-theme-muted:#b8c2d2;--hso-theme-surface:#111c2e;--hso-theme-elevated:#17243a;
 --hso-theme-border:rgba(220,232,250,.16);--hso-theme-accent:#9fc4ff;--hso-theme-accent-strong:#d5e7ff;
 --hso-theme-on-accent:#10213a;--hso-theme-shadow:0 18px 42px rgba(0,0,0,.24);--hso-theme-radius:22px;
 --hso-theme-control-radius:13px;--hso-theme-control-bg:rgba(7,15,27,.58);--hso-theme-control-text:#f4f7fc;
 --hso-theme-glass:none;--hso-theme-highlight:none;color:var(--hso-theme-text)
}
body.dashboard-page[data-hso-theme] .dashboard-topbar,body.dashboard-page[data-hso-theme] .dashboard-card,
body.dashboard-page[data-hso-theme] .account-modal,body.dashboard-page[data-hso-theme] .dashboard-account-details,
body.dashboard-page[data-hso-theme] .account-detail-card,body.dashboard-page[data-hso-theme] .jupiter-connection{
 color:var(--hso-theme-text);border-color:var(--hso-theme-border)
}
body.dashboard-page[data-hso-theme] .dashboard-topbar{
 border-radius:var(--hso-theme-radius);background:var(--hso-theme-surface);box-shadow:var(--hso-theme-shadow);
 backdrop-filter:var(--hso-theme-glass);-webkit-backdrop-filter:var(--hso-theme-glass)
}
body.dashboard-page[data-hso-theme] .dashboard-card,body.dashboard-page[data-hso-theme] .account-modal,
body.dashboard-page[data-hso-theme] .account-detail-card,body.dashboard-page[data-hso-theme] .jupiter-connection{
 border-radius:var(--hso-theme-radius);background:var(--hso-theme-elevated);box-shadow:var(--hso-theme-shadow);
 backdrop-filter:none;-webkit-backdrop-filter:none
}
body.dashboard-page[data-hso-theme] .dashboard-account-details{
 border-radius:var(--hso-theme-radius);background:var(--hso-theme-surface);box-shadow:var(--hso-theme-shadow);
 backdrop-filter:var(--hso-theme-glass);-webkit-backdrop-filter:var(--hso-theme-glass)
}
body.dashboard-page[data-hso-theme] .dashboard-heading h1,body.dashboard-page[data-hso-theme] .dashboard-brand,
body.dashboard-page[data-hso-theme] .dashboard-card-title,body.dashboard-page[data-hso-theme] .account-modal-title,
body.dashboard-page[data-hso-theme] .account-section-heading,body.dashboard-page[data-hso-theme] .account-detail-value,
body.dashboard-page[data-hso-theme] .dashboard-account-name{color:var(--hso-theme-text);text-shadow:none}
body.dashboard-page[data-hso-theme] .dashboard-card-kicker,body.dashboard-page[data-hso-theme] .dashboard-card-status,
body.dashboard-page[data-hso-theme] .account-section-description,body.dashboard-page[data-hso-theme] .account-detail-note,
body.dashboard-page[data-hso-theme] .account-feature-status,body.dashboard-page[data-hso-theme] .grades-empty-note,
body.dashboard-page[data-hso-theme] .grades-hint,body.dashboard-page[data-hso-theme] .grades-status-message,
body.dashboard-page[data-hso-theme] .customization-group-note,body.dashboard-page[data-hso-theme] .customization-credit,
body.dashboard-page[data-hso-theme] .customization-field,body.dashboard-page[data-hso-theme] .customization-status,
body.dashboard-page[data-hso-theme] .jupiter-connection p,body.dashboard-page[data-hso-theme] .jupiter-connection-status,
body.dashboard-page[data-hso-theme] .dashboard-account-username{color:var(--hso-theme-muted)}
body.dashboard-page[data-hso-theme] .account-detail-title,body.dashboard-page[data-hso-theme] .customization-group-heading h4{color:var(--hso-theme-text)}
body.dashboard-page[data-hso-theme] .dashboard-account-divider{background:var(--hso-theme-border);box-shadow:none}
body.dashboard-page[data-hso-theme] .account-tab{
 min-height:44px;border:1px solid var(--hso-theme-border);border-radius:var(--hso-theme-control-radius);
 background:transparent;color:var(--hso-theme-muted);box-shadow:none;
 transition:background-color .2s ease,border-color .2s ease,color .2s ease,transform .2s ease,box-shadow .2s ease
}
body.dashboard-page[data-hso-theme] .account-tab[aria-selected="true"]{
 border-color:var(--hso-theme-accent);background:var(--hso-theme-accent);color:var(--hso-theme-on-accent);box-shadow:0 3px 12px rgba(0,0,0,.14)
}
body.dashboard-page[data-hso-theme] .grades-button,body.dashboard-page[data-hso-theme] .grades-upload-label,
body.dashboard-page[data-hso-theme] .account-footer-button,body.dashboard-page[data-hso-theme] .dashboard-logout,
body.dashboard-page[data-hso-theme] .customization-reset,body.dashboard-page[data-hso-theme] .account-settings-trigger,
body.dashboard-page[data-hso-theme] .account-modal-close{
 min-height:42px;border:1px solid var(--hso-theme-border);border-radius:var(--hso-theme-control-radius);
 background:var(--hso-theme-control-bg);color:var(--hso-theme-control-text);box-shadow:none;
 transition:background-color .2s ease,border-color .2s ease,color .2s ease,transform .2s ease,box-shadow .2s ease
}
body.dashboard-page[data-hso-theme] .grades-button.primary,body.dashboard-page[data-hso-theme] #jupiter-save,
body.dashboard-page[data-hso-theme] #grades-save{border-color:transparent;background:var(--hso-theme-accent);color:var(--hso-theme-on-accent)}
body.dashboard-page[data-hso-theme] .grades-button:hover,body.dashboard-page[data-hso-theme] .grades-upload-label:hover,
body.dashboard-page[data-hso-theme] .account-footer-button:hover,body.dashboard-page[data-hso-theme] .customization-reset:hover,
body.dashboard-page[data-hso-theme] .account-settings-trigger:hover,body.dashboard-page[data-hso-theme] .account-modal-close:hover{
 border-color:var(--hso-theme-accent);background:color-mix(in srgb,var(--hso-theme-control-bg) 70%,var(--hso-theme-accent) 30%)
}
body.dashboard-page[data-hso-theme] .dashboard-logout:hover{border-color:#ef8791;background:rgba(173,48,64,.18)}
body.dashboard-page[data-hso-theme] .customization-control,body.dashboard-page[data-hso-theme] .jupiter-connection-form input,
body.dashboard-page[data-hso-theme] .grade-edit-row input{
 min-height:43px;border:1px solid var(--hso-theme-border);border-radius:var(--hso-theme-control-radius);
 background:var(--hso-theme-control-bg);color:var(--hso-theme-control-text);box-shadow:none
}
body.dashboard-page[data-hso-theme] .customization-control option{background:var(--hso-theme-elevated);color:var(--hso-theme-text)}
body.dashboard-page[data-hso-theme] .grades-item{border-bottom-color:var(--hso-theme-border)}
body.dashboard-page[data-hso-theme] .grades-class,body.dashboard-page[data-hso-theme] .grades-letter,
body.dashboard-page[data-hso-theme] .grades-percent{color:var(--hso-theme-text)}
body.dashboard-page[data-hso-theme] .dashboard-topbar:before,body.dashboard-page[data-hso-theme] .dashboard-card:before,
body.dashboard-page[data-hso-theme] .account-detail-card:before{background:var(--hso-theme-highlight)}
body.dashboard-page[data-hso-theme] button:focus-visible,body.dashboard-page[data-hso-theme] a:focus-visible,
body.dashboard-page[data-hso-theme] input:focus-visible,body.dashboard-page[data-hso-theme] select:focus-visible{
 outline:3px solid var(--hso-theme-accent-strong);outline-offset:3px
}

/* 01 / Liquid Glass — functional controls float above an opaque content layer. */
body.dashboard-page[data-hso-theme="liquid-glass"]{
 --hso-theme-text:#f5f7fc;--hso-theme-muted:#b6c1d2;--hso-theme-surface:linear-gradient(145deg,rgba(48,61,82,.68),rgba(14,24,42,.76));
 --hso-theme-elevated:rgba(13,23,40,.96);--hso-theme-border:rgba(230,240,255,.2);--hso-theme-accent:#a9caff;
 --hso-theme-accent-strong:#d7e7ff;--hso-theme-on-accent:#10213b;--hso-theme-radius:25px;--hso-theme-control-radius:14px;
 --hso-theme-control-bg:rgba(255,255,255,.075);--hso-theme-control-text:#f5f7fc;--hso-theme-glass:blur(28px) saturate(180%)
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details{
 border-color:rgba(240,246,255,.28);background:linear-gradient(145deg,rgba(255,255,255,.18),rgba(255,255,255,.045) 45%,rgba(10,20,38,.46));
 box-shadow:0 18px 52px rgba(0,0,0,.24),inset 0 1px 0 rgba(255,255,255,.3)
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-card,body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal,
body.dashboard-page[data-hso-theme="liquid-glass"] .account-detail-card,body.dashboard-page[data-hso-theme="liquid-glass"] .jupiter-connection{background:rgba(13,23,40,.96)}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-tab{border-color:rgba(227,238,255,.14);background:rgba(255,255,255,.055);color:#e6edf8}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-tab[aria-selected="true"]{
 border-color:rgba(255,255,255,.38);background:rgba(255,255,255,.18);color:#fff;box-shadow:0 4px 16px rgba(0,0,0,.18),inset 0 1px 0 rgba(255,255,255,.18)
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger{
 border-color:rgba(255,255,255,.38);background:rgba(255,255,255,.12);backdrop-filter:blur(18px) saturate(180%);-webkit-backdrop-filter:blur(18px) saturate(180%)
}

/* 02 / Material 3 — tonal elevation, expressive shapes, and one clear primary action. */
body.dashboard-page[data-hso-theme="material-3"]{
 --hso-theme-text:#f1efff;--hso-theme-muted:#c5c1db;--hso-theme-surface:#191a2a;--hso-theme-elevated:#24253a;
 --hso-theme-border:rgba(220,215,255,.14);--hso-theme-accent:#d0bcff;--hso-theme-accent-strong:#eadfff;
 --hso-theme-on-accent:#30204f;--hso-theme-shadow:0 4px 12px rgba(0,0,0,.18);--hso-theme-radius:26px;
 --hso-theme-control-radius:18px;--hso-theme-control-bg:#303149;--hso-theme-control-text:#f1efff
}
body.dashboard-page[data-hso-theme="material-3"] .dashboard-topbar{border-radius:28px;background:#24253a;box-shadow:0 2px 6px rgba(0,0,0,.2)}
body.dashboard-page[data-hso-theme="material-3"] .dashboard-card,body.dashboard-page[data-hso-theme="material-3"] .account-modal,
body.dashboard-page[data-hso-theme="material-3"] .account-detail-card{border-color:rgba(220,215,255,.1);background:#24253a;box-shadow:0 2px 8px rgba(0,0,0,.18)}
body.dashboard-page[data-hso-theme="material-3"] .dashboard-card:nth-child(odd),
body.dashboard-page[data-hso-theme="material-3"] .account-detail-card:nth-child(odd){background:#292a41}
body.dashboard-page[data-hso-theme="material-3"] .account-tab,
body.dashboard-page[data-hso-theme="material-3"] .grades-button,
body.dashboard-page[data-hso-theme="material-3"] .customization-reset{border-radius:999px}
body.dashboard-page[data-hso-theme="material-3"] .dashboard-card-kicker{color:#d0bcff;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
body.dashboard-page[data-hso-theme="material-3"] .dashboard-card-title,
body.dashboard-page[data-hso-theme="material-3"] .account-section-heading{letter-spacing:-.035em;font-weight:720}

/* 03 / Frutiger Aero — optimistic sky-and-water color, organic gloss, luminous edges. */
body.dashboard-page[data-hso-theme="frutiger-aero"]{
 --hso-theme-text:#f2fcff;--hso-theme-muted:#c2e8f5;--hso-theme-surface:linear-gradient(150deg,rgba(65,176,218,.64),rgba(9,60,104,.84));
 --hso-theme-elevated:linear-gradient(145deg,rgba(39,139,187,.82),rgba(7,49,89,.94));--hso-theme-border:rgba(188,245,255,.48);
 --hso-theme-accent:#9df0ff;--hso-theme-accent-strong:#e2fbff;--hso-theme-on-accent:#073a5d;
 --hso-theme-shadow:0 18px 44px rgba(0,66,117,.34),inset 1px 1px 2px rgba(255,255,255,.55);
 --hso-theme-radius:30px;--hso-theme-control-radius:999px;--hso-theme-control-bg:rgba(3,53,91,.54);
 --hso-theme-control-text:#f2fcff;--hso-theme-glass:blur(18px) saturate(165%);
 --hso-theme-highlight:linear-gradient(118deg,rgba(255,255,255,.3),transparent 34%,rgba(103,221,255,.1))
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-card,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-detail-card{
 border-color:rgba(204,248,255,.5);background:linear-gradient(145deg,rgba(180,239,255,.24),rgba(29,145,197,.24) 38%,rgba(4,58,101,.84));
 box-shadow:0 20px 48px rgba(0,58,112,.32),inset 1px 1px 2px rgba(255,255,255,.72),inset 0 -3px 7px rgba(0,68,118,.22);
 backdrop-filter:blur(18px) saturate(165%);-webkit-backdrop-filter:blur(18px) saturate(165%)
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-tab[aria-selected="true"],
body.dashboard-page[data-hso-theme="frutiger-aero"] .grades-button.primary{
 border-color:rgba(255,255,255,.82);background:linear-gradient(180deg,#f2ffff,#9beeff 45%,#45b7e5);color:#06436a;
 box-shadow:0 5px 14px rgba(0,49,88,.26),inset 0 1px 0 #fff
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-app-icon{
 border-radius:18px;background:linear-gradient(145deg,#efffff,#83e4fb 48%,#1687c4);box-shadow:0 0 18px rgba(118,225,255,.38),inset 1px 1px 2px #fff
}

/* 04 / Y2K — liquid chrome, translucent plastic, and iridescent accents. */
body.dashboard-page[data-hso-theme="y2k"]{
 --hso-theme-text:#fbf8ff;--hso-theme-muted:#d5cde7;--hso-theme-surface:linear-gradient(145deg,#44445c,#20233b 42%,#666b88 52%,#24263d 70%,#11162a);
 --hso-theme-elevated:linear-gradient(145deg,#34374f,#1d2139 44%,#494c67 53%,#1a1d32);--hso-theme-border:rgba(233,231,255,.5);
 --hso-theme-accent:#e8c5ff;--hso-theme-accent-strong:#fff0ff;--hso-theme-on-accent:#34204c;
 --hso-theme-shadow:0 18px 42px rgba(5,6,22,.42),inset 0 1px 1px rgba(255,255,255,.72);
 --hso-theme-radius:20px;--hso-theme-control-radius:999px;--hso-theme-control-bg:linear-gradient(145deg,#555b78,#20253e 55%,#737995);
 --hso-theme-control-text:#fff;--hso-theme-glass:blur(14px) saturate(145%);
 --hso-theme-highlight:linear-gradient(112deg,rgba(255,255,255,.32),transparent 28%,rgba(236,192,255,.14) 66%,rgba(255,255,255,.18))
}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-topbar,body.dashboard-page[data-hso-theme="y2k"] .dashboard-card,
body.dashboard-page[data-hso-theme="y2k"] .account-modal,body.dashboard-page[data-hso-theme="y2k"] .account-detail-card{
 border-color:rgba(242,235,255,.6);
 background:linear-gradient(135deg,rgba(255,255,255,.22),rgba(113,105,151,.15) 24%,rgba(27,29,52,.94) 52%,rgba(203,205,235,.18) 69%,rgba(20,22,40,.96));
 box-shadow:0 18px 46px rgba(4,5,23,.46),inset 0 1px 1px rgba(255,255,255,.78),inset 0 -3px 7px rgba(0,0,0,.42);
 backdrop-filter:blur(14px) saturate(145%);-webkit-backdrop-filter:blur(14px) saturate(145%)
}
body.dashboard-page[data-hso-theme="y2k"] .account-tab[aria-selected="true"],
body.dashboard-page[data-hso-theme="y2k"] .grades-button.primary{
 border-color:#fff;background:linear-gradient(180deg,#fff,#e5e9ff 22%,#b9b3d9 48%,#5e6687 54%,#d8d7f0 78%,#8f92b4);
 color:#252841;box-shadow:0 4px 12px rgba(0,0,0,.3),inset 0 1px 1px #fff
}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-card-title{color:#f2e8ff;text-shadow:0 0 14px rgba(192,171,255,.2)}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-app-icon{
 border-radius:12px;border-color:#f8edff;background:linear-gradient(145deg,#fff,#b8bfdc 35%,#5b6685 52%,#f2ddff 72%,#8471b8);color:#20223a
}

/* 05 / Aqua — classic Mac OS X polish, pinstriped chrome, blue gel controls. */
body.dashboard-page[data-hso-theme="aqua"]{
 --hso-theme-text:#f5fbff;--hso-theme-muted:#c8e0f1;--hso-theme-surface:linear-gradient(180deg,#5da9d8,#23699f 42%,#123f70);
 --hso-theme-elevated:linear-gradient(180deg,#244f77,#173d65 55%,#0b2b4d);--hso-theme-border:rgba(224,247,255,.58);
 --hso-theme-accent:#aee7ff;--hso-theme-accent-strong:#e8f9ff;--hso-theme-on-accent:#07375f;
 --hso-theme-shadow:0 14px 34px rgba(0,24,59,.4),inset 0 1px 1px rgba(255,255,255,.8);
 --hso-theme-radius:18px;--hso-theme-control-radius:999px;--hso-theme-control-bg:linear-gradient(180deg,#315f89,#14395e);
 --hso-theme-control-text:#fff
}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-topbar{
 border-radius:18px;background:repeating-linear-gradient(180deg,rgba(255,255,255,.11) 0 1px,transparent 1px 3px),linear-gradient(180deg,#bfeaff 0%,#5da8dc 18%,#267ab9 50%,#15558d 52%,#2e83bd 76%,#124a7f 100%);
 box-shadow:0 12px 30px rgba(0,28,66,.36),inset 0 1px 1px #fff,inset 0 -2px 4px rgba(0,28,62,.52)
}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-card,body.dashboard-page[data-hso-theme="aqua"] .account-modal,
body.dashboard-page[data-hso-theme="aqua"] .account-detail-card{
 border-radius:18px;background:linear-gradient(180deg,rgba(173,220,248,.22),rgba(29,80,122,.94) 28%,rgba(8,43,78,.98));
 box-shadow:0 14px 34px rgba(0,24,59,.38),inset 0 1px 1px rgba(255,255,255,.52),inset 0 -2px 4px rgba(0,20,54,.48)
}
body.dashboard-page[data-hso-theme="aqua"] .account-modal-header{
 background:repeating-linear-gradient(180deg,rgba(255,255,255,.075) 0 1px,transparent 1px 3px)
}
body.dashboard-page[data-hso-theme="aqua"] .account-tab[aria-selected="true"],
body.dashboard-page[data-hso-theme="aqua"] .grades-button.primary{
 border-color:#effbff;background:linear-gradient(180deg,#fff 0%,#d9f4ff 18%,#91d7f7 46%,#3d9bd7 51%,#1572b4 100%);color:#07365e;
 box-shadow:0 4px 12px rgba(0,24,64,.28),inset 0 1px 1px #fff,inset 0 -2px 3px rgba(0,38,78,.22)
}

/* 06 / Material 3 (Glass) — expressive M3 color and shape, with a distinct tinted-glass material. */
body.dashboard-page[data-hso-theme="material-3-glass"]{
 --hso-theme-text:#f6f1ff;--hso-theme-muted:#d4cae9;--hso-theme-surface:linear-gradient(145deg,rgba(68,61,103,.78),rgba(29,32,62,.86));
 --hso-theme-elevated:linear-gradient(145deg,rgba(63,59,94,.82),rgba(28,32,60,.9));--hso-theme-border:rgba(232,221,255,.36);
 --hso-theme-accent:#e4c7ff;--hso-theme-accent-strong:#fff0ff;--hso-theme-on-accent:#35234e;
 --hso-theme-shadow:0 20px 52px rgba(14,7,37,.34),inset 1px 1px 2px rgba(255,255,255,.48);
 --hso-theme-radius:28px;--hso-theme-control-radius:999px;--hso-theme-control-bg:rgba(19,19,42,.48);
 --hso-theme-control-text:#fbf7ff;--hso-theme-glass:blur(22px) saturate(165%);
 --hso-theme-highlight:linear-gradient(118deg,rgba(255,255,255,.28),transparent 31%,rgba(211,179,255,.12))
}
body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-card,
body.dashboard-page[data-hso-theme="material-3-glass"] .account-modal,
body.dashboard-page[data-hso-theme="material-3-glass"] .account-detail-card{
 border-color:rgba(231,220,255,.4);background:linear-gradient(145deg,rgba(89,81,128,.64),rgba(26,30,59,.84));
 backdrop-filter:blur(24px) saturate(175%);-webkit-backdrop-filter:blur(24px) saturate(175%);
 box-shadow:0 22px 56px rgba(11,8,34,.36),inset 1px 1px 2px rgba(255,255,255,.48)
}
body.dashboard-page[data-hso-theme="material-3-glass"] .account-tab{border-radius:999px;background:rgba(238,225,255,.09)}
body.dashboard-page[data-hso-theme="material-3-glass"] .account-tab[aria-selected="true"]{
 border-color:rgba(255,255,255,.64);background:linear-gradient(135deg,#f0ddff,#c7b4f1 55%,#a79bdc);color:#302348;
 box-shadow:0 5px 16px rgba(12,5,34,.26),inset 0 1px 0 #fff
}
body.dashboard-page[data-hso-theme="material-3-glass"] .account-tab:active,
body.dashboard-page[data-hso-theme="material-3-glass"] .grades-button:active,
body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-account-trigger:active{transform:scale(.97);transition-duration:170ms}
body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-card-title{letter-spacing:-.035em;font-weight:740}

/* 07 / Windows 11 Fluent — opaque Mica-like foundations, transient Acrylic flyouts. */
body.dashboard-page[data-hso-theme="fluent"]{
 --hso-theme-text:#f1f5fb;--hso-theme-muted:#bcc8d8;
 --hso-theme-surface:color-mix(in srgb,var(--hso-background-color,#0e1729) 78%,#8094ad 22%);
 --hso-theme-elevated:#1c2a3e;--hso-theme-border:rgba(218,232,250,.16);
 --hso-theme-accent:#80b9ff;--hso-theme-accent-strong:#d5e9ff;--hso-theme-on-accent:#092e59;
 --hso-theme-shadow:0 8px 24px rgba(0,0,0,.2);--hso-theme-radius:8px;--hso-theme-control-radius:4px;
 --hso-theme-control-bg:#142238;--hso-theme-control-text:#f1f5fb
}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-topbar{
 border-radius:8px;background:var(--hso-theme-surface);backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 3px 12px rgba(0,0,0,.18)
}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-card,body.dashboard-page[data-hso-theme="fluent"] .account-modal,
body.dashboard-page[data-hso-theme="fluent"] .account-detail-card{border-radius:8px;background:#1c2a3e;box-shadow:0 3px 12px rgba(0,0,0,.17)}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-details{
 border-radius:8px;border-color:rgba(220,235,255,.26);background:rgba(23,37,57,.78);
 backdrop-filter:blur(30px) saturate(145%);-webkit-backdrop-filter:blur(30px) saturate(145%)
}
body.dashboard-page[data-hso-theme="fluent"] .account-tab{border-radius:4px}
body.dashboard-page[data-hso-theme="fluent"] .account-tab[aria-selected="true"]{
 border-color:rgba(128,185,255,.25);border-left:3px solid #80b9ff;background:rgba(128,185,255,.14);color:#f1f5fb;box-shadow:none
}
body.dashboard-page[data-hso-theme="fluent"] .grades-button,
body.dashboard-page[data-hso-theme="fluent"] .customization-reset{border-radius:4px}

/* 08 / Neumorphism — one shared base plane, raised cards, and recessed controls. */
body.dashboard-page[data-hso-theme="neumorphism"]{
 --hso-theme-text:#e8eef7;--hso-theme-muted:#acbbcf;
 --hso-theme-surface:var(--hso-background-color,#0e1729);
 --hso-theme-elevated:var(--hso-background-color,#0e1729);
 --hso-theme-border:rgba(220,235,255,.075);
 --hso-theme-accent:#9eb9df;--hso-theme-accent-strong:#dceaff;--hso-theme-on-accent:#142943;
 --hso-theme-shadow:10px 10px 24px rgba(0,0,0,.34),-8px -8px 20px rgba(190,215,245,.075);
 --hso-theme-radius:22px;--hso-theme-control-radius:13px;
 --hso-theme-control-bg:var(--hso-background-color,#0e1729);--hso-theme-control-text:#e8eef7
}
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-card,
body.dashboard-page[data-hso-theme="neumorphism"] .account-modal,
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-account-details,
body.dashboard-page[data-hso-theme="neumorphism"] .account-detail-card,
body.dashboard-page[data-hso-theme="neumorphism"] .jupiter-connection{
 border:1px solid rgba(220,235,255,.075);
 background:var(--hso-background-color,#0e1729);
 box-shadow:10px 10px 24px rgba(0,0,0,.34),-8px -8px 20px rgba(190,215,245,.075)
}
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-heading h1,
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-brand,
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-card-title,
body.dashboard-page[data-hso-theme="neumorphism"] .account-modal-title{color:#e8eef7}
body.dashboard-page[data-hso-theme="neumorphism"] .dashboard-card-kicker{color:#a9c0df}
body.dashboard-page[data-hso-theme="neumorphism"] .account-tab,
body.dashboard-page[data-hso-theme="neumorphism"] .grades-button,
body.dashboard-page[data-hso-theme="neumorphism"] .customization-reset{
 border-color:rgba(220,235,255,.06);
 background:var(--hso-background-color,#0e1729);
 color:#e8eef7;
 box-shadow:4px 4px 9px rgba(0,0,0,.32),-4px -4px 9px rgba(190,215,245,.075)
}
body.dashboard-page[data-hso-theme="neumorphism"] .account-tab[aria-selected="true"]{
 border-color:rgba(220,235,255,.08);
 background:var(--hso-background-color,#0e1729);
 color:#dceaff;
 box-shadow:inset 4px 4px 8px rgba(0,0,0,.32),inset -4px -4px 8px rgba(190,215,245,.075)
}
body.dashboard-page[data-hso-theme="neumorphism"] .grades-button.primary{
 border-color:rgba(220,235,255,.12);background:#415c80;color:#fff;
 box-shadow:4px 4px 9px rgba(0,0,0,.3),-4px -4px 9px rgba(190,215,245,.075)
}
body.dashboard-page[data-hso-theme="neumorphism"] .customization-control,
body.dashboard-page[data-hso-theme="neumorphism"] .jupiter-connection-form input,
body.dashboard-page[data-hso-theme="neumorphism"] .grade-edit-row input{
 border-color:rgba(220,235,255,.055);
 background:var(--hso-background-color,#0e1729);
 color:#e8eef7;
 box-shadow:inset 4px 4px 8px rgba(0,0,0,.32),inset -4px -4px 8px rgba(190,215,245,.075)
}
/* 09 / Minimal — flat, quiet, typography-led, and free of decorative gloss. */
body.dashboard-page[data-hso-theme="minimal"]{
 --hso-theme-text:#f2f4f7;--hso-theme-muted:#aeb6c2;--hso-theme-surface:#121820;--hso-theme-elevated:#171f29;
 --hso-theme-border:rgba(226,235,245,.13);--hso-theme-accent:#dce8f6;--hso-theme-accent-strong:#fff;
 --hso-theme-on-accent:#1b2734;--hso-theme-shadow:none;--hso-theme-radius:13px;--hso-theme-control-radius:8px;
 --hso-theme-control-bg:#0e141c;--hso-theme-control-text:#f2f4f7
}
body.dashboard-page[data-hso-theme="minimal"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="minimal"] .dashboard-card,
body.dashboard-page[data-hso-theme="minimal"] .account-modal,
body.dashboard-page[data-hso-theme="minimal"] .account-detail-card,
body.dashboard-page[data-hso-theme="minimal"] .dashboard-account-details{
 border-radius:13px;background:#171f29;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none
}
body.dashboard-page[data-hso-theme="minimal"] .dashboard-topbar:before,
body.dashboard-page[data-hso-theme="minimal"] .dashboard-topbar:after,
body.dashboard-page[data-hso-theme="minimal"] .dashboard-card:before,
body.dashboard-page[data-hso-theme="minimal"] .account-detail-card:before{display:none}
body.dashboard-page[data-hso-theme="minimal"] .dashboard-card{border:1px solid rgba(226,235,245,.13)}
body.dashboard-page[data-hso-theme="minimal"] .dashboard-card-title,
body.dashboard-page[data-hso-theme="minimal"] .account-section-heading{font-weight:620;letter-spacing:-.04em}
body.dashboard-page[data-hso-theme="minimal"] .account-tab{border-color:transparent;background:transparent;border-radius:8px}
body.dashboard-page[data-hso-theme="minimal"] .account-tab[aria-selected="true"]{
 border-color:rgba(226,235,245,.16);background:rgba(226,235,245,.09);color:#fff;box-shadow:none
}
body.dashboard-page[data-hso-theme="minimal"] .grades-button,
body.dashboard-page[data-hso-theme="minimal"] .customization-reset{border-radius:8px}

/* 10 / Cyberpunk — nocturnal panels, neon cyan, and magenta signal accents. */
body.dashboard-page[data-hso-theme="cyberpunk"]{
 --hso-theme-text:#effdff;--hso-theme-muted:#b8d2df;--hso-theme-surface:linear-gradient(135deg,#0a1224,#17152b 60%,#1b1024);
 --hso-theme-elevated:linear-gradient(135deg,#0c192c,#121b31 55%,#25132d);--hso-theme-border:rgba(0,239,255,.38);
 --hso-theme-accent:#00eaff;--hso-theme-accent-strong:#a8faff;--hso-theme-on-accent:#061c2a;
 --hso-theme-shadow:0 0 0 1px rgba(0,230,255,.08),0 14px 34px rgba(0,0,0,.44),0 0 22px rgba(0,219,255,.1);
 --hso-theme-radius:0px;--hso-theme-control-radius:0px;--hso-theme-control-bg:rgba(4,12,26,.8);--hso-theme-control-text:#eaffff
}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-card,
body.dashboard-page[data-hso-theme="cyberpunk"] .account-modal,
body.dashboard-page[data-hso-theme="cyberpunk"] .account-detail-card{
 border-color:rgba(0,239,255,.38);background:linear-gradient(135deg,rgba(8,20,39,.97),rgba(24,15,43,.96));
 box-shadow:0 0 0 1px rgba(0,235,255,.08),0 0 22px rgba(0,219,255,.1),0 14px 34px rgba(0,0,0,.36)
}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-topbar:before,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-card:before{background:linear-gradient(110deg,rgba(0,234,255,.12),transparent 42%,rgba(255,0,190,.1))}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-card-kicker,
body.dashboard-page[data-hso-theme="cyberpunk"] .customization-group-heading h4{
 color:#00eaff;letter-spacing:.13em;text-transform:uppercase
}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-card-title{color:#fff;text-shadow:0 0 12px rgba(0,225,255,.28)}
body.dashboard-page[data-hso-theme="cyberpunk"] .account-tab[aria-selected="true"],
body.dashboard-page[data-hso-theme="cyberpunk"] .grades-button.primary{
 border-color:#00eaff;background:linear-gradient(100deg,rgba(0,234,255,.2),rgba(255,0,191,.18));color:#f4feff;
 box-shadow:0 0 16px rgba(0,225,255,.18),inset 0 0 12px rgba(0,225,255,.06)
}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-app-icon{
 border-color:rgba(0,239,255,.8);box-shadow:0 0 14px rgba(0,239,255,.25),0 0 22px rgba(255,0,188,.12)
}

/* 11 / Retro Terminal — phosphor monochrome, monospace hierarchy, rectangular rules. */
body.dashboard-page[data-hso-theme="retro-terminal"]{
 --hso-theme-text:#c5ffd9;--hso-theme-muted:#87cda1;--hso-theme-surface:#061b14;--hso-theme-elevated:#08251a;
 --hso-theme-border:rgba(115,255,170,.44);--hso-theme-accent:#66ff9f;--hso-theme-accent-strong:#c7ffdc;
 --hso-theme-on-accent:#042014;--hso-theme-shadow:0 0 18px rgba(0,255,130,.08);
 --hso-theme-radius:0px;--hso-theme-control-radius:0px;--hso-theme-control-bg:#04170f;--hso-theme-control-text:#c5ffd9
}
body.dashboard-page[data-hso-theme="retro-terminal"] *{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono",monospace!important}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-card,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-modal,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-details,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-detail-card,
body.dashboard-page[data-hso-theme="retro-terminal"] .jupiter-connection{
 border:1px solid rgba(115,255,170,.44);border-radius:0;background:#061b14;box-shadow:0 0 18px rgba(0,255,130,.07);
 backdrop-filter:none;-webkit-backdrop-filter:none
}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-heading h1,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-brand,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-card-title,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-modal-title{
 color:#c5ffd9;text-shadow:0 0 9px rgba(83,255,151,.22);letter-spacing:.025em
}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-card-kicker{
 color:#66ff9f;letter-spacing:.14em;text-transform:uppercase
}
body.dashboard-page[data-hso-theme="retro-terminal"] .account-tab,
body.dashboard-page[data-hso-theme="retro-terminal"] .grades-button,
body.dashboard-page[data-hso-theme="retro-terminal"] .customization-reset{
 border-radius:0;text-transform:uppercase;letter-spacing:.035em
}
body.dashboard-page[data-hso-theme="retro-terminal"] .account-tab[aria-selected="true"],
body.dashboard-page[data-hso-theme="retro-terminal"] .grades-button.primary{
 border-color:#66ff9f;background:rgba(46,255,135,.16);color:#c5ffd9;box-shadow:inset 0 0 10px rgba(0,255,130,.08)
}

/* Theme-picker swatches are miniature visual compositions. */
.preview-liquid-glass{background:linear-gradient(145deg,#53617a,#16243b 68%,#91aaca)}
.preview-material-3{background:linear-gradient(145deg,#3b3559,#24253a 62%,#d0bcff)}
.preview-frutiger-aero{background:radial-gradient(circle at 76% 20%,#fff 0 5%,transparent 6%),linear-gradient(145deg,#a5f0ff,#39b9df 45%,#075a9c)}
.preview-y2k{background:linear-gradient(135deg,#fbfaff,#aeb9d5 24%,#4a4d70 46%,#edc9fb 68%,#59647f)}
.preview-aqua{background:repeating-linear-gradient(180deg,rgba(255,255,255,.15) 0 1px,transparent 1px 3px),linear-gradient(180deg,#d9f5ff,#51a9df 47%,#0b4c83)}
.preview-material-3-glass{background:linear-gradient(145deg,rgba(224,209,255,.88),rgba(99,89,160,.92) 55%,#30284b)}
.preview-fluent{background:linear-gradient(145deg,#7c91aa,#32445c 56%,#17273d)}
.preview-neumorphism{background:linear-gradient(145deg,#f8fbff,#cbd5e2)}
.preview-minimal{background:linear-gradient(145deg,#303b49,#111820)}
.preview-cyberpunk{background:linear-gradient(135deg,#0a1428,#15283d 56%,#4a1847)}
.preview-retro-terminal{background:linear-gradient(145deg,#04170f,#0a422a 66%,#0e6c40)}
.preview-liquid-glass:before{background:rgba(255,255,255,.27)}
.preview-material-3:after{background:#d0bcff;box-shadow:29px 0 0 -5px rgba(208,188,255,.42)}
.preview-frutiger-aero:after{border-radius:18px 8px 18px 8px;background:linear-gradient(180deg,rgba(255,255,255,.82),rgba(255,255,255,.18))}
.preview-y2k:before{background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,.08))}
.preview-aqua:before{background:repeating-linear-gradient(180deg,rgba(255,255,255,.8) 0 1px,transparent 1px 3px)}
.preview-material-3-glass:after{background:rgba(231,220,255,.42);box-shadow:29px 0 0 -5px rgba(231,220,255,.2)}
.preview-fluent:before{background:rgba(225,238,255,.42)}
.preview-neumorphism:before{background:#edf2f8;box-shadow:0 3px 6px rgba(70,86,108,.25)}
.preview-minimal:before{background:rgba(255,255,255,.36)}
.preview-cyberpunk:after{background:linear-gradient(90deg,#00eaff,rgba(255,0,191,.55))}
.preview-retro-terminal:before{background:rgba(102,255,159,.75)}
.preview-retro-terminal:after{background:rgba(102,255,159,.16);box-shadow:29px 0 0 -5px rgba(102,255,159,.08)}

/* Match operating-system accessibility preferences. */
@media(prefers-reduced-transparency:reduce){
 body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar,
 body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details,
 body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-topbar,
 body.dashboard-page[data-hso-theme="material-3-glass"] .dashboard-card,
 body.dashboard-page[data-hso-theme="material-3-glass"] .account-modal,
 body.dashboard-page[data-hso-theme="material-3-glass"] .account-detail-card,
 body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-details{
  backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:var(--hso-theme-elevated)!important
 }
}

@media(prefers-color-scheme:light) and (prefers-reduced-transparency:reduce){
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details,
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal{
    background:#f1f5fa;border-color:rgba(28,49,76,.28);
    box-shadow:0 12px 32px rgba(17,34,57,.12);
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger{background:#e4ebf4}
}
@media(prefers-color-scheme:light) and (prefers-contrast:more){
  body.dashboard-page[data-hso-theme="liquid-glass"]{
    --hso-theme-muted:#334a67;
    --hso-theme-border:rgba(23,38,60,.42);
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details,
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal{border-width:2px}
}
@media(prefers-contrast:more){
 body.dashboard-page[data-hso-theme]{--hso-theme-border:rgba(255,255,255,.48)}
 body.dashboard-page[data-hso-theme="neumorphism"]{--hso-theme-border:#718198}
 body.dashboard-page[data-hso-theme] .account-tab,body.dashboard-page[data-hso-theme] .customization-control,
 body.dashboard-page[data-hso-theme] .grades-button,body.dashboard-page[data-hso-theme] .customization-reset{border-width:2px}
}
@media(prefers-reduced-motion:reduce){
 body.dashboard-page[data-hso-theme] *,body.dashboard-page[data-hso-theme] *:before,body.dashboard-page[data-hso-theme] *:after{
  animation:none!important;transition:none!important;scroll-behavior:auto!important
 }
 body.dashboard-page[data-hso-theme] button:active,body.dashboard-page[data-hso-theme] .account-tab:active{transform:none!important}
}

/* Jupiter Ed is inline connection content, not a themed surface card. */
body.dashboard-page[data-hso-theme] .jupiter-connection{
 margin:0!important;padding:0!important;border:0!important;border-radius:0!important;
 background:transparent!important;box-shadow:none!important;
 backdrop-filter:none!important;-webkit-backdrop-filter:none!important;
}

/* Frutiger Aero refinement — Web 2.0 gloss, reflective gel, aquatic depth,
   humanist rhythm, and a bright blue/green tertiary palette. */
body.dashboard-page[data-hso-theme="frutiger-aero"]{
 --hso-theme-text:#f2fcff;--hso-theme-muted:#c8edf5;
 --hso-theme-surface:linear-gradient(145deg,rgba(150,235,255,.3),rgba(24,139,197,.28) 46%,rgba(5,62,112,.78));
 --hso-theme-elevated:linear-gradient(145deg,rgba(81,193,228,.26),rgba(8,87,145,.78) 55%,rgba(4,48,91,.92));
 --hso-theme-border:rgba(211,249,255,.68);--hso-theme-accent:#b7f5ff;
 --hso-theme-accent-strong:#efffff;--hso-theme-on-accent:#06436b;
 --hso-theme-shadow:0 18px 42px rgba(0,57,106,.32),inset 0 1px 0 rgba(255,255,255,.72),inset 0 -2px 5px rgba(0,65,110,.18);
 --hso-theme-radius:26px;--hso-theme-control-radius:999px;
 --hso-theme-control-bg:linear-gradient(180deg,rgba(220,251,255,.22),rgba(29,130,183,.42) 42%,rgba(4,55,101,.72));
 --hso-theme-control-text:#f5fdff;--hso-theme-glass:blur(22px) saturate(185%);
 --hso-theme-highlight:linear-gradient(112deg,rgba(255,255,255,.62),transparent 28%,rgba(173,245,255,.12) 65%,rgba(255,255,255,.18));
}
/* Reflective acrylic title bar with a bright Vista-era glass edge. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-topbar{
 border:1px solid rgba(221,250,255,.72);border-radius:24px;
 background:radial-gradient(ellipse at 18% -42%,rgba(255,255,255,.68),transparent 58%),linear-gradient(180deg,rgba(220,252,255,.46),rgba(103,213,243,.32) 38%,rgba(16,113,174,.56) 55%,rgba(6,59,111,.76));
 box-shadow:0 18px 42px rgba(0,55,111,.32),inset 0 2px 1px rgba(255,255,255,.88),inset 0 -2px 5px rgba(0,57,106,.3);
 backdrop-filter:blur(24px) saturate(185%);-webkit-backdrop-filter:blur(24px) saturate(185%);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-topbar:before{
 inset:1px;border-radius:23px;opacity:1;mix-blend-mode:screen;
 background:radial-gradient(ellipse at 12% 0%,rgba(255,255,255,.66),transparent 44%),radial-gradient(circle at 84% 22%,rgba(222,255,255,.24) 0 9px,transparent 10px),radial-gradient(circle at 88% 35%,rgba(222,255,255,.16) 0 4px,transparent 5px),linear-gradient(112deg,rgba(255,255,255,.22),transparent 34%,rgba(151,240,255,.1) 76%,rgba(255,255,255,.22));
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-brand{color:#f5feff;text-shadow:0 1px 2px rgba(0,44,82,.38),0 0 16px rgba(187,246,255,.28)}
/* Layered water-light reflections in the content planes; no page-background image. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-card,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-detail-card{
 border:1px solid rgba(211,249,255,.62);
 background:radial-gradient(circle at 91% 14%,rgba(224,255,255,.2) 0 2px,transparent 3px),radial-gradient(circle at 85% 22%,rgba(211,253,255,.12) 0 7px,transparent 8px),radial-gradient(ellipse at 10% 0%,rgba(167,239,255,.27),transparent 48%),linear-gradient(145deg,rgba(112,218,244,.32),rgba(22,127,184,.42) 43%,rgba(4,56,103,.88));
 box-shadow:0 22px 52px rgba(0,54,105,.34),inset 0 2px 1px rgba(255,255,255,.8),inset 0 -3px 8px rgba(0,47,91,.28);
 backdrop-filter:blur(20px) saturate(180%);-webkit-backdrop-filter:blur(20px) saturate(180%);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-card:before,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-detail-card:before{
 inset:1px;border-radius:25px;opacity:.92;mix-blend-mode:screen;
 background:linear-gradient(118deg,rgba(255,255,255,.34),transparent 31%,transparent 70%,rgba(255,255,255,.12)),radial-gradient(ellipse at 22% 0%,rgba(255,255,255,.28),transparent 38%);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-card:hover,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-detail-card:hover{
 border-color:rgba(235,255,255,.84);box-shadow:0 26px 58px rgba(0,61,116,.4),inset 0 2px 1px rgba(255,255,255,.88),inset 0 -3px 8px rgba(0,47,91,.24);transform:translateY(-2px);
}
/* Humanist typography rhythm while respecting the selected user font. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-heading h1,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-title,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-section-heading{
 letter-spacing:-.035em;font-weight:650;text-shadow:0 2px 14px rgba(0,49,91,.34);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-card-kicker,
body.dashboard-page[data-hso-theme="frutiger-aero"] .customization-group-heading h4{
 color:#d5ffab;font-weight:750;letter-spacing:.12em;text-transform:uppercase;text-shadow:0 1px 8px rgba(0,56,77,.32);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-card-title{color:#f6feff;font-weight:720;letter-spacing:-.025em;text-shadow:0 1px 8px rgba(0,45,83,.26)}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-detail-title{color:#f3fdff;text-shadow:0 1px 5px rgba(0,45,83,.24)}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-detail-title img{filter:drop-shadow(0 1px 3px rgba(0,45,83,.35)) brightness(1.12)}
/* Reflective gel tabs, with a distinct glossy selected state. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-tab{
 min-height:43px;border:1px solid rgba(208,248,255,.38);border-radius:999px;
 background:linear-gradient(180deg,rgba(207,249,255,.2),rgba(24,119,174,.22) 48%,rgba(3,62,112,.34));color:#dff8ff;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.38),inset 0 -2px 3px rgba(0,54,100,.18),0 2px 5px rgba(0,45,84,.12);text-shadow:0 1px 3px rgba(0,44,80,.35);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-tab:hover{
 border-color:rgba(239,255,255,.82);background:linear-gradient(180deg,rgba(231,255,255,.42),rgba(69,177,218,.36) 52%,rgba(5,86,144,.56));color:#fff;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.72),0 5px 13px rgba(0,57,104,.2);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-tab[aria-selected="true"]{
 border-color:#f3ffff;background:linear-gradient(180deg,#fff 0%,#d2f8ff 18%,#8de4f6 49%,#30a9d7 52%,#0878b8 100%);
 color:#06436b;font-weight:750;text-shadow:0 1px 0 rgba(255,255,255,.75);
 box-shadow:0 5px 15px rgba(0,55,105,.28),inset 0 2px 1px #fff,inset 0 -2px 3px rgba(0,57,107,.3);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-tab[aria-selected="true"]:before{background:linear-gradient(180deg,#edffff,#83eaff 48%,#0876b8);box-shadow:0 0 12px rgba(164,245,255,.7)}
/* Gel controls: bright specular rim, colored body, darker lower lip. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .grades-button,
body.dashboard-page[data-hso-theme="frutiger-aero"] .grades-upload-label,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-footer-button,
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-logout,
body.dashboard-page[data-hso-theme="frutiger-aero"] .customization-reset,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-settings-trigger,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close{
 border:1px solid rgba(220,251,255,.66);border-radius:999px;
 background:linear-gradient(180deg,rgba(236,255,255,.4),rgba(115,211,239,.3) 42%,rgba(8,103,163,.68) 53%,rgba(4,64,119,.86));
 color:#f5fdff;box-shadow:0 4px 11px rgba(0,48,91,.24),inset 0 2px 1px rgba(255,255,255,.86),inset 0 -2px 4px rgba(0,42,84,.36);text-shadow:0 1px 3px rgba(0,43,81,.45);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .grades-button.primary,
body.dashboard-page[data-hso-theme="frutiger-aero"] #jupiter-save,
body.dashboard-page[data-hso-theme="frutiger-aero"] #grades-save{
 border-color:#f4ffff;background:linear-gradient(180deg,#fff 0%,#e5ffcb 13%,#c8f47e 47%,#78c934 52%,#388e2b 100%);
 color:#174d31;box-shadow:0 5px 15px rgba(0,55,72,.3),inset 0 2px 1px #fff,inset 0 -2px 3px rgba(28,92,31,.3);text-shadow:0 1px 0 rgba(255,255,255,.55);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .grades-button:hover,
body.dashboard-page[data-hso-theme="frutiger-aero"] .grades-upload-label:hover,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-footer-button:hover,
body.dashboard-page[data-hso-theme="frutiger-aero"] .customization-reset:hover,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-settings-trigger:hover,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:hover{
 border-color:#fff;background:linear-gradient(180deg,#fff,rgba(198,247,255,.94) 40%,#45b7e1 52%,#0871af);color:#fff;transform:translateY(-1px);
 box-shadow:0 7px 18px rgba(0,54,102,.32),inset 0 2px 1px #fff,inset 0 -2px 3px rgba(0,48,91,.28);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .grades-button.primary:hover,
body.dashboard-page[data-hso-theme="frutiger-aero"] #jupiter-save:hover,
body.dashboard-page[data-hso-theme="frutiger-aero"] #grades-save:hover{background:linear-gradient(180deg,#fff,#edffd8 14%,#d5fa92 48%,#8bd747 52%,#4ba736);color:#174d31}
body.dashboard-page[data-hso-theme="frutiger-aero"] .grades-button:active,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-footer-button:active,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-tab:active{transform:translateY(1px) scale(.985);box-shadow:inset 0 2px 4px rgba(0,48,91,.28),0 1px 3px rgba(0,45,84,.16)}
/* Recessed aqua wells for text entry, with a bright inner rim at focus. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .customization-control,
body.dashboard-page[data-hso-theme="frutiger-aero"] .jupiter-connection-form input,
body.dashboard-page[data-hso-theme="frutiger-aero"] .grade-edit-row input{
 border:1px solid rgba(199,244,255,.48);border-radius:14px;background:linear-gradient(180deg,rgba(1,49,88,.76),rgba(5,91,137,.56));color:#f4fdff;
 box-shadow:inset 0 2px 5px rgba(0,35,73,.4),inset 0 1px 0 rgba(229,254,255,.22),0 1px 0 rgba(255,255,255,.16);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .customization-control:focus,
body.dashboard-page[data-hso-theme="frutiger-aero"] .jupiter-connection-form input:focus,
body.dashboard-page[data-hso-theme="frutiger-aero"] .grade-edit-row input:focus{
 border-color:#eaffff;box-shadow:0 0 0 3px rgba(147,235,255,.25),inset 0 2px 5px rgba(0,35,73,.3),inset 0 1px 0 rgba(255,255,255,.3);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .customization-control option{background:#07558c;color:#f4fdff}
body.dashboard-page[data-hso-theme="frutiger-aero"] .customization-field,
body.dashboard-page[data-hso-theme="frutiger-aero"] .jupiter-connection-form label{color:#e3f8ff;font-weight:650}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-feature-status,
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-card-status{
 border:1px solid rgba(212,249,255,.48);border-radius:999px;background:linear-gradient(180deg,rgba(224,255,255,.2),rgba(13,101,151,.34));
 color:#eaffff;box-shadow:inset 0 1px 0 rgba(255,255,255,.34),0 2px 7px rgba(0,48,91,.12);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-detail-status{color:#d7ff9e;text-shadow:0 1px 5px rgba(0,47,72,.3)}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-account-divider{height:2px;background:linear-gradient(90deg,transparent,rgba(218,252,255,.7) 16%,rgba(139,230,247,.4) 84%,transparent);box-shadow:0 1px 2px rgba(0,43,81,.2)}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-account-trigger{
 border:1px solid rgba(236,255,255,.86);background:linear-gradient(145deg,#f3ffff 0%,#9beeff 38%,#169bd0 62%,#07528f 100%);
 box-shadow:0 6px 18px rgba(0,57,105,.36),inset 0 2px 1px rgba(255,255,255,.94),inset 0 -3px 5px rgba(0,42,85,.32);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-account-details{
 border:1px solid rgba(214,251,255,.68);background:linear-gradient(145deg,rgba(191,245,255,.42),rgba(25,138,189,.48) 45%,rgba(4,59,107,.92));
 box-shadow:0 24px 56px rgba(0,45,94,.38),inset 0 2px 1px rgba(255,255,255,.78),inset 0 -3px 6px rgba(0,46,89,.3);
 backdrop-filter:blur(24px) saturate(185%);-webkit-backdrop-filter:blur(24px) saturate(185%);
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .jupiter-connection-heading .jupiter-brand-icon{
 border:1px solid rgba(219,251,255,.6);border-radius:10px;background:linear-gradient(145deg,#f4ffff,#80dff4 52%,#1684ba);
 box-shadow:0 4px 10px rgba(0,55,97,.28),inset 0 1px 0 #fff;
}
/* A more recognizable miniature gel interface in the theme selector. */
.preview-frutiger-aero{
 background:radial-gradient(circle at 73% 21%,rgba(255,255,255,.98) 0 3%,rgba(255,255,255,.4) 4%,transparent 7%),radial-gradient(circle at 86% 48%,rgba(221,255,255,.7) 0 5%,transparent 6%),radial-gradient(ellipse at 22% 8%,#eaffff 0,#8beaff 18%,transparent 38%),linear-gradient(155deg,#83e7f8 0%,#27b6dd 42%,#0874b5 68%,#064576 100%);
}
.preview-frutiger-aero:before{
 left:7px;right:7px;top:7px;height:9px;border:1px solid rgba(255,255,255,.8);border-radius:7px;
 background:linear-gradient(180deg,#fff 0%,#d9fbff 35%,#78d9f1 55%,#219dce 100%);box-shadow:0 2px 4px rgba(0,47,84,.25),inset 0 1px 0 #fff;
}
.preview-frutiger-aero:after{
 left:7px;right:23px;bottom:7px;height:20px;border:1px solid rgba(232,255,255,.72);border-radius:7px 15px 7px 15px;
 background:linear-gradient(180deg,rgba(255,255,255,.92),rgba(167,241,255,.56) 48%,rgba(30,151,204,.58));
 box-shadow:0 2px 5px rgba(0,49,85,.3),31px 0 0 -5px rgba(196,255,220,.52),inset 0 1px 0 #fff;
}
/* Honor operating-system transparency and motion preferences. */
@media(prefers-reduced-transparency:reduce){
 body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-topbar,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-card,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .account-detail-card,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-account-details{
  backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:linear-gradient(145deg,#2c9bc5,#07558c 62%,#063b70)!important;
 }
}
@media(prefers-reduced-motion:reduce){
 body.dashboard-page[data-hso-theme="frutiger-aero"] .dashboard-card,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .account-detail-card,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .grades-button,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .account-tab{transition:none!important;transform:none!important}
}


/* Geometry consistency pass.
   Fluent follows Windows' progressive 8/4/0 geometry; the two terminal/neon
   systems use strict square geometry throughout. */

/* Windows 11 Fluent: 8px app surfaces, 4px controls, 0px where edges join.
   No pill buttons, oversized corners, or competing corner-radius scales. */
body.dashboard-page[data-hso-theme="fluent"]{
 --hso-theme-radius:8px;
 --hso-theme-control-radius:4px;
}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-card,
body.dashboard-page[data-hso-theme="fluent"] .account-modal,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-details,
body.dashboard-page[data-hso-theme="fluent"] .account-detail-card{
 border-radius:8px!important;
}
body.dashboard-page[data-hso-theme="fluent"] .account-modal-header{
 border-radius:7px 7px 0 0;
}
body.dashboard-page[data-hso-theme="fluent"] .account-modal-nav{
 border-radius:0;
}
body.dashboard-page[data-hso-theme="fluent"] .account-tab,
body.dashboard-page[data-hso-theme="fluent"] .grades-button,
body.dashboard-page[data-hso-theme="fluent"] .grades-upload-label,
body.dashboard-page[data-hso-theme="fluent"] .account-footer-button,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-logout,
body.dashboard-page[data-hso-theme="fluent"] .customization-reset,
body.dashboard-page[data-hso-theme="fluent"] .account-settings-trigger,
body.dashboard-page[data-hso-theme="fluent"] .account-modal-close,
body.dashboard-page[data-hso-theme="fluent"] .customization-control,
body.dashboard-page[data-hso-theme="fluent"] .jupiter-connection-form input,
body.dashboard-page[data-hso-theme="fluent"] .grade-edit-row input,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-card-status,
body.dashboard-page[data-hso-theme="fluent"] .account-feature-status{
 border-radius:4px!important;
}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-app-icon{
 border-radius:8px!important;
}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-trigger,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-avatar,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-avatar-fallback{
 border-radius:50%!important;
}
body.dashboard-page[data-hso-theme="fluent"] .account-tab:before{
 border-radius:0;
}
body.dashboard-page[data-hso-theme="fluent"] .account-tab[aria-selected="true"]{
 border-left:3px solid #80b9ff;
 border-radius:4px!important;
}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-card:before,
body.dashboard-page[data-hso-theme="fluent"] .account-detail-card:before{
 border-radius:7px;
}

/* Cyberpunk: square-edged panels and controls, with the neon grid doing the work. */
body.dashboard-page[data-hso-theme="cyberpunk"]{
 --hso-theme-radius:0px;
 --hso-theme-control-radius:0px;
}
body.dashboard-page[data-hso-theme="cyberpunk"] *,
body.dashboard-page[data-hso-theme="cyberpunk"] *:before,
body.dashboard-page[data-hso-theme="cyberpunk"] *:after{
 border-radius:0!important;
}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-account-trigger,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-account-avatar,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-account-avatar-fallback{
 border-radius:50%!important;
}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-card,
body.dashboard-page[data-hso-theme="cyberpunk"] .account-modal,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-account-details,
body.dashboard-page[data-hso-theme="cyberpunk"] .account-detail-card,
body.dashboard-page[data-hso-theme="cyberpunk"] .customization-theme-choice,
body.dashboard-page[data-hso-theme="cyberpunk"] .customization-theme-preview{
 border-radius:0!important;
}
body.dashboard-page[data-hso-theme="cyberpunk"] .account-tab,
body.dashboard-page[data-hso-theme="cyberpunk"] .grades-button,
body.dashboard-page[data-hso-theme="cyberpunk"] .grades-upload-label,
body.dashboard-page[data-hso-theme="cyberpunk"] .account-footer-button,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-logout,
body.dashboard-page[data-hso-theme="cyberpunk"] .customization-reset,
body.dashboard-page[data-hso-theme="cyberpunk"] .account-settings-trigger,
body.dashboard-page[data-hso-theme="cyberpunk"] .account-modal-close,
body.dashboard-page[data-hso-theme="cyberpunk"] .customization-control,
body.dashboard-page[data-hso-theme="cyberpunk"] .jupiter-connection-form input,
body.dashboard-page[data-hso-theme="cyberpunk"] .grade-edit-row input,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-card-status,
body.dashboard-page[data-hso-theme="cyberpunk"] .account-feature-status{
 border-radius:0!important;
}

/* Retro Terminal: CRT-era rectangular geometry, zero rounded corners and zero pills. */
body.dashboard-page[data-hso-theme="retro-terminal"]{
 --hso-theme-radius:0px;
 --hso-theme-control-radius:0px;
}
body.dashboard-page[data-hso-theme="retro-terminal"] *,
body.dashboard-page[data-hso-theme="retro-terminal"] *:before,
body.dashboard-page[data-hso-theme="retro-terminal"] *:after{
 border-radius:0!important;
}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-trigger,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-avatar,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-avatar-fallback{
 border-radius:50%!important;
}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-card,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-modal,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-details,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-detail-card,
body.dashboard-page[data-hso-theme="retro-terminal"] .customization-theme-choice,
body.dashboard-page[data-hso-theme="retro-terminal"] .customization-theme-preview,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-tab,
body.dashboard-page[data-hso-theme="retro-terminal"] .grades-button,
body.dashboard-page[data-hso-theme="retro-terminal"] .grades-upload-label,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-footer-button,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-logout,
body.dashboard-page[data-hso-theme="retro-terminal"] .customization-reset,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-settings-trigger,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-modal-close,
body.dashboard-page[data-hso-theme="retro-terminal"] .customization-control,
body.dashboard-page[data-hso-theme="retro-terminal"] .jupiter-connection-form input,
body.dashboard-page[data-hso-theme="retro-terminal"] .grade-edit-row input,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-card-status,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-feature-status{
 border-radius:0!important;
}

/* Theme selection tiles must follow the selected system's shape vocabulary too. */
body.dashboard-page[data-hso-theme="fluent"] .customization-theme-choice,
body.dashboard-page[data-hso-theme="fluent"] .customization-theme-preview{
 border-radius:8px!important;
}
body.dashboard-page[data-hso-theme="fluent"] .customization-theme-preview:before,
body.dashboard-page[data-hso-theme="fluent"] .customization-theme-preview:after{
 border-radius:4px;
}


/* Complete geometry pass: consistent component roles, no stray legacy radii.
   Fluent, Cyberpunk, and Retro Terminal stay angular; Aqua and Y2K keep their
   rounded period-specific character with a single deliberate radius hierarchy. */

/* Windows 11 Fluent: 8px surfaces, 4px controls, and square adjoining edges. */
body.dashboard-page[data-hso-theme="fluent"]{--hso-theme-radius:8px;--hso-theme-control-radius:4px}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-card,
body.dashboard-page[data-hso-theme="fluent"] .account-modal,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-details,
body.dashboard-page[data-hso-theme="fluent"] .account-detail-card,
body.dashboard-page[data-hso-theme="fluent"] .customization-theme-choice,
body.dashboard-page[data-hso-theme="fluent"] .customization-theme-preview{border-radius:8px!important}
body.dashboard-page[data-hso-theme="fluent"] .account-modal-header{border-radius:8px 8px 0 0!important}
body.dashboard-page[data-hso-theme="fluent"] .account-modal-nav,
body.dashboard-page[data-hso-theme="fluent"] .account-tab:before{border-radius:0!important}
body.dashboard-page[data-hso-theme="fluent"] .account-tab,
body.dashboard-page[data-hso-theme="fluent"] .grades-button,
body.dashboard-page[data-hso-theme="fluent"] .grades-upload-label,
body.dashboard-page[data-hso-theme="fluent"] .account-footer-button,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-logout,
body.dashboard-page[data-hso-theme="fluent"] .customization-reset,
body.dashboard-page[data-hso-theme="fluent"] .account-settings-trigger,
body.dashboard-page[data-hso-theme="fluent"] .account-modal-close,
body.dashboard-page[data-hso-theme="fluent"] .customization-control,
body.dashboard-page[data-hso-theme="fluent"] .jupiter-connection-form input,
body.dashboard-page[data-hso-theme="fluent"] .grade-edit-row input,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-card-status,
body.dashboard-page[data-hso-theme="fluent"] .account-feature-status{border-radius:4px!important}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-app-icon,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-card:before,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-card:after,
body.dashboard-page[data-hso-theme="fluent"] .account-detail-card:before,
body.dashboard-page[data-hso-theme="fluent"] .account-detail-card:after{border-radius:8px!important}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-trigger,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-avatar,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-avatar-fallback,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-trigger img,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-avatar img{border-radius:50%!important}

/* Cyberpunk and Retro Terminal: strict rectangles, including nested controls and swatches. */
body.dashboard-page[data-hso-theme="cyberpunk"] *,
body.dashboard-page[data-hso-theme="cyberpunk"] *::before,
body.dashboard-page[data-hso-theme="cyberpunk"] *::after,
body.dashboard-page[data-hso-theme="retro-terminal"] *,
body.dashboard-page[data-hso-theme="retro-terminal"] *::before,
body.dashboard-page[data-hso-theme="retro-terminal"] *::after{border-radius:0!important}
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-account-trigger,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-account-avatar,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-account-avatar-fallback,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-account-trigger img,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-account-avatar img,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-trigger,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-avatar,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-avatar-fallback,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-trigger img,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-avatar img{border-radius:50%!important}

/* Aqua: 18px window surfaces, capsule actions, and 8px recessed text fields. */
body.dashboard-page[data-hso-theme="aqua"]{--hso-theme-radius:18px;--hso-theme-control-radius:999px}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-card,
body.dashboard-page[data-hso-theme="aqua"] .account-modal,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-account-details,
body.dashboard-page[data-hso-theme="aqua"] .account-detail-card{border-radius:18px!important}
body.dashboard-page[data-hso-theme="aqua"] .account-modal-header{border-radius:18px 18px 0 0!important}
body.dashboard-page[data-hso-theme="aqua"] .account-modal-nav,
body.dashboard-page[data-hso-theme="aqua"] .account-tab:before{border-radius:0!important}
body.dashboard-page[data-hso-theme="aqua"] .account-tab,
body.dashboard-page[data-hso-theme="aqua"] .grades-button,
body.dashboard-page[data-hso-theme="aqua"] .grades-upload-label,
body.dashboard-page[data-hso-theme="aqua"] .account-footer-button,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-logout,
body.dashboard-page[data-hso-theme="aqua"] .customization-reset,
body.dashboard-page[data-hso-theme="aqua"] .account-settings-trigger,
body.dashboard-page[data-hso-theme="aqua"] .account-modal-close,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-card-status,
body.dashboard-page[data-hso-theme="aqua"] .account-feature-status{border-radius:999px!important}
body.dashboard-page[data-hso-theme="aqua"] .customization-control,
body.dashboard-page[data-hso-theme="aqua"] .jupiter-connection-form input,
body.dashboard-page[data-hso-theme="aqua"] .grade-edit-row input{border-radius:8px!important}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-app-icon,
body.dashboard-page[data-hso-theme="aqua"] .jupiter-connection-heading .jupiter-brand-icon{border-radius:12px!important}
body.dashboard-page[data-hso-theme="aqua"] .customization-theme-choice{border-radius:16px!important}
body.dashboard-page[data-hso-theme="aqua"] .customization-theme-preview{border-radius:12px!important}
body.dashboard-page[data-hso-theme="aqua"] .customization-theme-preview:before,
body.dashboard-page[data-hso-theme="aqua"] .customization-theme-preview:after{border-radius:6px!important}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-account-trigger,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-account-avatar,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-account-avatar-fallback,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-account-trigger img,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-account-avatar img{border-radius:50%!important}

/* Y2K: 20px chrome/plastic panels, capsule actions, and 12px inset fields. */
body.dashboard-page[data-hso-theme="y2k"]{--hso-theme-radius:20px;--hso-theme-control-radius:999px}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-card,
body.dashboard-page[data-hso-theme="y2k"] .account-modal,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-account-details,
body.dashboard-page[data-hso-theme="y2k"] .account-detail-card{border-radius:20px!important}
body.dashboard-page[data-hso-theme="y2k"] .account-modal-header{border-radius:20px 20px 0 0!important}
body.dashboard-page[data-hso-theme="y2k"] .account-modal-nav,
body.dashboard-page[data-hso-theme="y2k"] .account-tab:before{border-radius:0!important}
body.dashboard-page[data-hso-theme="y2k"] .account-tab,
body.dashboard-page[data-hso-theme="y2k"] .grades-button,
body.dashboard-page[data-hso-theme="y2k"] .grades-upload-label,
body.dashboard-page[data-hso-theme="y2k"] .account-footer-button,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-logout,
body.dashboard-page[data-hso-theme="y2k"] .customization-reset,
body.dashboard-page[data-hso-theme="y2k"] .account-settings-trigger,
body.dashboard-page[data-hso-theme="y2k"] .account-modal-close,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-card-status,
body.dashboard-page[data-hso-theme="y2k"] .account-feature-status{border-radius:999px!important}
body.dashboard-page[data-hso-theme="y2k"] .customization-control,
body.dashboard-page[data-hso-theme="y2k"] .jupiter-connection-form input,
body.dashboard-page[data-hso-theme="y2k"] .grade-edit-row input,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-app-icon{border-radius:12px!important}
body.dashboard-page[data-hso-theme="y2k"] .customization-theme-choice{border-radius:16px!important}
body.dashboard-page[data-hso-theme="y2k"] .customization-theme-preview{border-radius:12px!important}
body.dashboard-page[data-hso-theme="y2k"] .customization-theme-preview:before,
body.dashboard-page[data-hso-theme="y2k"] .customization-theme-preview:after{border-radius:6px!important}
body.dashboard-page[data-hso-theme="y2k"] .dashboard-account-trigger,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-account-avatar,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-account-avatar-fallback,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-account-trigger img,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-account-avatar img{border-radius:50%!important}

/* Keep inset highlights on the exact same corner curve as their parent panel.
   The legacy account-detail-card highlight had a hard-coded 18px radius, which
   creates a second, visibly different curve on square and 8px themes. */
body.dashboard-page[data-hso-theme="fluent"] .dashboard-topbar::before,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-topbar::after,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-card::before,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-card::after,
body.dashboard-page[data-hso-theme="fluent"] .account-modal::before,
body.dashboard-page[data-hso-theme="fluent"] .account-modal::after,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-details::before,
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-details::after,
body.dashboard-page[data-hso-theme="fluent"] .account-detail-card::before,
body.dashboard-page[data-hso-theme="fluent"] .account-detail-card::after,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-topbar::before,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-topbar::after,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-card::before,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-card::after,
body.dashboard-page[data-hso-theme="cyberpunk"] .account-modal::before,
body.dashboard-page[data-hso-theme="cyberpunk"] .account-modal::after,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-account-details::before,
body.dashboard-page[data-hso-theme="cyberpunk"] .dashboard-account-details::after,
body.dashboard-page[data-hso-theme="cyberpunk"] .account-detail-card::before,
body.dashboard-page[data-hso-theme="cyberpunk"] .account-detail-card::after,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-topbar::before,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-topbar::after,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-card::before,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-card::after,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-modal::before,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-modal::after,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-details::before,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-details::after,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-detail-card::before,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-detail-card::after,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-topbar::before,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-topbar::after,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-card::before,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-card::after,
body.dashboard-page[data-hso-theme="aqua"] .account-modal::before,
body.dashboard-page[data-hso-theme="aqua"] .account-modal::after,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-account-details::before,
body.dashboard-page[data-hso-theme="aqua"] .dashboard-account-details::after,
body.dashboard-page[data-hso-theme="aqua"] .account-detail-card::before,
body.dashboard-page[data-hso-theme="aqua"] .account-detail-card::after,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-topbar::before,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-topbar::after,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-card::before,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-card::after,
body.dashboard-page[data-hso-theme="y2k"] .account-modal::before,
body.dashboard-page[data-hso-theme="y2k"] .account-modal::after,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-account-details::before,
body.dashboard-page[data-hso-theme="y2k"] .dashboard-account-details::after,
body.dashboard-page[data-hso-theme="y2k"] .account-detail-card::before,
body.dashboard-page[data-hso-theme="y2k"] .account-detail-card::after{
 border-radius:inherit!important;
}


/* HSoCrack Liquid Glass: floating functional surfaces, quiet solid content. */
:root:has(body.dashboard-page[data-hso-theme="liquid-glass"]){color-scheme:light dark}
body.dashboard-page[data-hso-theme="liquid-glass"]{
  --hso-theme-text:#f5f8fd;
  --hso-theme-muted:#bdc9d9;
  --hso-theme-surface:rgba(11,21,36,.74);
  --hso-theme-elevated:#111e32;
  --hso-theme-border:rgba(226,237,252,.17);
  --hso-theme-accent:#dce9fb;
  --hso-theme-accent-strong:#f2f7ff;
  --hso-theme-on-accent:#15253d;
  --hso-theme-control-bg:#0c192b;
  --hso-theme-control-text:#f5f8fd;
  --hso-lg-regular-fill:rgba(11,21,36,.74);
  --hso-lg-clear-fill:rgba(255,255,255,.10);
  --hso-lg-content-surface:#111e32;
  --hso-lg-content-raised:#17263d;
  color:var(--hso-theme-text);
}

/* Regular glass toolbar: the full-bleed content can move beneath it. */
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar{
  position:sticky;top:max(10px,env(safe-area-inset-top));z-index:20;
  width:min(100%,1180px);max-width:1180px;height:auto;min-height:66px;flex:0 0 auto;
  margin:0 auto;padding:8px 14px 8px 16px;
  border:1px solid rgba(231,240,253,.23);border-radius:26px;
  background:var(--hso-lg-regular-fill);
  -webkit-backdrop-filter:blur(28px) saturate(165%) brightness(1.08);
  backdrop-filter:blur(28px) saturate(165%) brightness(1.08);
  box-shadow:0 14px 40px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.25);
  transition:border-color .24s ease,background-color .24s ease,box-shadow .24s ease;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar:before{
  inset:1px;border-radius:inherit;
  background:linear-gradient(180deg,rgba(255,255,255,.23),rgba(255,255,255,.045) 15%,transparent 52%);
  opacity:.82;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar:after{
  background:radial-gradient(280px circle at var(--mouse-x,50%) var(--mouse-y,38%),rgba(255,255,255,.17),rgba(255,255,255,.045) 34%,transparent 72%);
  mix-blend-mode:screen;opacity:.72;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-brand{color:#f7f9fd;text-shadow:0 1px 8px rgba(0,0,0,.12)}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-app-icon{
  border-color:rgba(255,255,255,.25);border-radius:15px;background:rgba(255,255,255,.085);
  box-shadow:0 4px 14px rgba(0,0,0,.15),inset 0 1px 0 rgba(255,255,255,.32);
}

/* The avatar is a clear, edge-lit control integrated into the toolbar. */
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger{
  border:1px solid rgba(255,255,255,.34);background:var(--hso-lg-clear-fill);
  -webkit-backdrop-filter:none;backdrop-filter:none;
  box-shadow:0 3px 10px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.42);
  transition:transform .22s cubic-bezier(.2,.8,.2,1),background-color .22s ease,border-color .22s ease,box-shadow .22s ease;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger:before{border-color:rgba(255,255,255,.28)}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger:after{
  background:radial-gradient(90px circle at var(--mouse-x,50%) var(--mouse-y,40%),rgba(255,255,255,.32),transparent 70%);
  mix-blend-mode:screen;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger:hover{
  transform:scale(1.025);border-color:rgba(255,255,255,.62);background:rgba(255,255,255,.17);
  box-shadow:0 5px 14px rgba(0,0,0,.18),inset 0 1px 0 rgba(255,255,255,.52);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger:active{transform:scale(.96)}

/* Text-heavy account menu: denser regular glass, not a clear media overlay. */
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details{
  top:calc(100% + 12px);padding:20px;border:1px solid rgba(231,240,253,.24);border-radius:23px;
  background:linear-gradient(145deg,rgba(255,255,255,.12),rgba(255,255,255,.035) 42%,rgba(5,14,27,.16)),var(--hso-lg-regular-fill);
  -webkit-backdrop-filter:blur(30px) saturate(170%) brightness(1.08);
  backdrop-filter:blur(30px) saturate(170%) brightness(1.08);
  box-shadow:0 24px 64px rgba(0,0,0,.34),inset 0 1px 0 rgba(255,255,255,.26);
  transform:perspective(1000px) translate3d(0,-8px,0) scale(.975);
  transition:opacity .22s ease,transform .34s cubic-bezier(.2,.8,.2,1),visibility .34s;
  will-change:auto;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details:before{
  inset:1px;border-radius:inherit;
  background:radial-gradient(360px circle at var(--mouse-x,50%) var(--mouse-y,35%),rgba(255,255,255,.17),rgba(255,255,255,.035) 34%,transparent 72%);
  mix-blend-mode:screen;opacity:.72;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details:after{
  inset:1px;border:1px solid rgba(255,255,255,.11);border-radius:inherit;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.2);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account.is-open .dashboard-account-details{
  transform:perspective(1000px) translate3d(0,0,0) scale(1);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account.is-rippling .dashboard-account-details{filter:url(#liquid-refraction)}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-name{color:#f7f9fd;text-shadow:none}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-username{color:#c4d0e0}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-divider{background:rgba(226,237,252,.18);box-shadow:none}

/* Content is not glass: cards use a solid standard material with no backdrop blur. */
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-card,
body.dashboard-page[data-hso-theme="liquid-glass"] .account-detail-card{
  border:1px solid rgba(226,237,252,.105);border-radius:22px;
  background:var(--hso-lg-content-surface);box-shadow:0 8px 24px rgba(0,0,0,.16);
  -webkit-backdrop-filter:none;backdrop-filter:none;
  transition:border-color .2s ease,background-color .2s ease,box-shadow .2s ease;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-card:before,
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-card:after,
body.dashboard-page[data-hso-theme="liquid-glass"] .account-detail-card:before,
body.dashboard-page[data-hso-theme="liquid-glass"] .account-detail-card:after{
  display:none;background:none;box-shadow:none;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-card:hover,
body.dashboard-page[data-hso-theme="liquid-glass"] .account-detail-card:hover{
  transform:none;border-color:rgba(226,237,252,.18);box-shadow:0 10px 28px rgba(0,0,0,.19);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-heading h1{color:#f7f9fd;text-shadow:0 1px 12px rgba(0,0,0,.28)}

/* A single floating glass sheet for Account Center. */
body.dashboard-page[data-hso-theme="liquid-glass"] .account-overlay-backdrop{
  background:rgba(5,10,19,.2);-webkit-backdrop-filter:blur(0);backdrop-filter:blur(0);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-overlay.is-open .account-overlay-backdrop{
  background:rgba(5,10,19,.4);
  -webkit-backdrop-filter:blur(10px) saturate(125%) brightness(.76);
  backdrop-filter:blur(10px) saturate(125%) brightness(.76);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal{
  border:1px solid rgba(232,241,253,.25);border-radius:27px;
  background:linear-gradient(145deg,rgba(255,255,255,.15),rgba(255,255,255,.04) 34%,rgba(4,13,26,.18)),rgba(12,22,38,.84);
  -webkit-backdrop-filter:blur(34px) saturate(175%) brightness(1.06);
  backdrop-filter:blur(34px) saturate(175%) brightness(1.06);
  box-shadow:0 30px 84px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.3),inset 0 -1px 0 rgba(1,8,18,.2);
  filter:blur(7px);transform:translate3d(0,16px,0) scale(.985);
  transition:opacity .28s ease,filter .28s ease,transform .38s cubic-bezier(.2,.8,.2,1);
  will-change:auto;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal:before{
  inset:1px;border:1px solid rgba(255,255,255,.10);border-radius:inherit;
  background:radial-gradient(680px circle at var(--mouse-x,12%) var(--mouse-y,0%),rgba(255,255,255,.16),transparent 56%),linear-gradient(116deg,rgba(255,255,255,.10),transparent 35%,transparent 73%,rgba(255,255,255,.035));
}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal:after{
  content:"";position:absolute;inset:1px;z-index:0;border:1px solid rgba(255,255,255,.075);
  border-radius:inherit;pointer-events:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.18);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-overlay.is-open .account-modal{
  opacity:1;filter:blur(0);transform:translate3d(0,0,0) scale(1);transition-delay:.04s;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-overlay.is-closing .account-modal{
  opacity:0;filter:blur(5px);transform:translate3d(0,10px,0) scale(.99);transition-delay:0s;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal.is-rippling{filter:url(#liquid-refraction)!important}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal-header{
  position:sticky;top:0;z-index:4;border-bottom:1px solid rgba(226,237,252,.12);
  background:rgba(12,22,38,.56);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal-nav{
  background:transparent;border-right:1px solid rgba(226,237,252,.10);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-tab{
  min-height:44px;border:1px solid transparent;border-radius:12px;background:transparent;
  color:var(--hso-theme-muted);box-shadow:none;
  transition:background-color .2s ease,border-color .2s ease,color .2s ease;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-tab[aria-selected="true"]{
  border-color:rgba(226,237,252,.18);background:rgba(226,237,252,.105);
  color:var(--hso-theme-text);box-shadow:inset 0 1px 0 rgba(255,255,255,.12);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal-content{background:transparent}
body.dashboard-page[data-hso-theme="liquid-glass"] .account-detail-card{background:var(--hso-lg-content-raised)}

/* Controls are solid, with one restrained primary action and clear focus. */
body.dashboard-page[data-hso-theme="liquid-glass"] .account-settings-trigger,
body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal-close{
  min-width:44px;min-height:44px;border:1px solid rgba(226,237,252,.14);border-radius:13px;
  background:rgba(255,255,255,.055);color:var(--hso-theme-text);box-shadow:none;
  -webkit-backdrop-filter:none;backdrop-filter:none;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-logout,
body.dashboard-page[data-hso-theme="liquid-glass"] .grades-button,
body.dashboard-page[data-hso-theme="liquid-glass"] .grades-upload-label,
body.dashboard-page[data-hso-theme="liquid-glass"] .account-footer-button,
body.dashboard-page[data-hso-theme="liquid-glass"] .customization-reset{
  min-height:44px;border:1px solid rgba(226,237,252,.15);border-radius:13px;
  background:rgba(255,255,255,.06);color:var(--hso-theme-text);box-shadow:none;
  -webkit-backdrop-filter:none;backdrop-filter:none;
  transition:background-color .2s ease,border-color .2s ease,color .2s ease,transform .2s ease;
}
body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-logout:hover,
body.dashboard-page[data-hso-theme="liquid-glass"] .grades-button:hover,
body.dashboard-page[data-hso-theme="liquid-glass"] .grades-upload-label:hover,
body.dashboard-page[data-hso-theme="liquid-glass"] .account-footer-button:hover,
body.dashboard-page[data-hso-theme="liquid-glass"] .customization-reset:hover{
  border-color:rgba(226,237,252,.26);background:rgba(255,255,255,.105);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .grades-button.primary,
body.dashboard-page[data-hso-theme="liquid-glass"] #jupiter-save,
body.dashboard-page[data-hso-theme="liquid-glass"] #grades-save{
  border-color:transparent;background:#dce9fb;color:#15253d;
  box-shadow:0 4px 12px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.82);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .customization-control,
body.dashboard-page[data-hso-theme="liquid-glass"] .jupiter-connection-form input,
body.dashboard-page[data-hso-theme="liquid-glass"] .grade-edit-row input{
  border:1px solid rgba(226,237,252,.14);border-radius:12px;
  background:var(--hso-theme-control-bg);color:var(--hso-theme-control-text);
  box-shadow:inset 0 1px 2px rgba(0,0,0,.14);
}
body.dashboard-page[data-hso-theme="liquid-glass"] .customization-control option{background:#111e32;color:#f5f8fd}
body.dashboard-page[data-hso-theme="liquid-glass"] button:focus-visible,
body.dashboard-page[data-hso-theme="liquid-glass"] a:focus-visible,
body.dashboard-page[data-hso-theme="liquid-glass"] input:focus-visible,
body.dashboard-page[data-hso-theme="liquid-glass"] select:focus-visible,
body.dashboard-page[data-hso-theme="liquid-glass"] summary:focus-visible{outline:3px solid #c8ddfa;outline-offset:3px}

/* A light system appearance retains the same forms and visual hierarchy. */
@media(prefers-color-scheme:light){
  body.dashboard-page[data-hso-theme="liquid-glass"]{
    --hso-theme-text:#17263c;--hso-theme-muted:#43556d;--hso-theme-surface:rgba(247,250,255,.78);
    --hso-theme-elevated:#f1f5fa;--hso-theme-border:rgba(25,47,75,.16);
    --hso-theme-accent:#d6e5fa;--hso-theme-accent-strong:#315b91;
    --hso-theme-control-bg:#e8eef5;--hso-theme-control-text:#16263d;
    --hso-lg-regular-fill:rgba(247,250,255,.78);--hso-lg-clear-fill:rgba(255,255,255,.24);
    --hso-lg-content-surface:#f1f5fa;--hso-lg-content-raised:#e8eef5;
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details,
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal{
    border-color:rgba(28,49,76,.18);box-shadow:0 14px 40px rgba(17,34,57,.16),inset 0 1px 0 rgba(255,255,255,.88);
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-brand,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-name{color:#18283e;text-shadow:none}
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-username{color:#4b5b70}
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-card,
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-detail-card{
    border-color:rgba(28,49,76,.12);box-shadow:0 8px 22px rgba(17,34,57,.08);
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal-header{
    border-bottom-color:rgba(28,49,76,.12);background:rgba(247,250,255,.58);
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal{
    background:linear-gradient(145deg,rgba(255,255,255,.82),rgba(255,255,255,.56) 42%,rgba(228,236,247,.72)),rgba(247,250,255,.9);
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal:before{
    background:radial-gradient(680px circle at var(--mouse-x,12%) var(--mouse-y,0%),rgba(255,255,255,.78),transparent 56%),linear-gradient(116deg,rgba(255,255,255,.4),transparent 35%,transparent 73%,rgba(255,255,255,.12));
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal-nav{
    border-right-color:rgba(28,49,76,.12);
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger{
    border-color:rgba(28,49,76,.24);background:rgba(255,255,255,.28);
    box-shadow:0 3px 10px rgba(17,34,57,.1),inset 0 1px 0 rgba(255,255,255,.9);
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details:before{
    background:radial-gradient(360px circle at var(--mouse-x,50%) var(--mouse-y,35%),rgba(255,255,255,.66),rgba(255,255,255,.15) 34%,transparent 72%);
    mix-blend-mode:normal;
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-divider{background:rgba(28,49,76,.16)}
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-heading h1{color:#f7f9fd;text-shadow:0 1px 12px rgba(0,0,0,.34)}
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-settings-trigger,
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal-close,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-logout,
  body.dashboard-page[data-hso-theme="liquid-glass"] .grades-button,
  body.dashboard-page[data-hso-theme="liquid-glass"] .grades-upload-label,
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-footer-button,
  body.dashboard-page[data-hso-theme="liquid-glass"] .customization-reset{
    border-color:rgba(28,49,76,.15);background:rgba(255,255,255,.58);color:#17263c;
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-tab[aria-selected="true"]{
    border-color:rgba(28,49,76,.17);background:rgba(28,49,76,.08);color:#17263c;
    box-shadow:inset 0 1px 0 rgba(255,255,255,.85);
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .customization-control,
  body.dashboard-page[data-hso-theme="liquid-glass"] .jupiter-connection-form input,
  body.dashboard-page[data-hso-theme="liquid-glass"] .grade-edit-row input{
    border-color:rgba(28,49,76,.18);background:#e8eef5;color:#17263c;
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .grades-button.primary,
  body.dashboard-page[data-hso-theme="liquid-glass"] #jupiter-save,
  body.dashboard-page[data-hso-theme="liquid-glass"] #grades-save{
    background:#315b91;color:#fff;box-shadow:0 4px 12px rgba(17,34,57,.15),inset 0 1px 0 rgba(255,255,255,.28);
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] button:focus-visible,
  body.dashboard-page[data-hso-theme="liquid-glass"] a:focus-visible,
  body.dashboard-page[data-hso-theme="liquid-glass"] input:focus-visible,
  body.dashboard-page[data-hso-theme="liquid-glass"] select:focus-visible,
  body.dashboard-page[data-hso-theme="liquid-glass"] summary:focus-visible{outline-color:#315b91}
}

/* Accessibility preferences replace the material, never the interaction. */
@media(prefers-reduced-transparency:reduce){
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details,
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal{
    background:#101d31;border-color:rgba(226,237,252,.38);
    -webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:0 12px 32px rgba(0,0,0,.24);
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger{
    background:#23334a;-webkit-backdrop-filter:none;backdrop-filter:none;
  }
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account.is-rippling .dashboard-account-details,
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal.is-rippling{filter:none!important}
}
@media(prefers-contrast:more){
  body.dashboard-page[data-hso-theme="liquid-glass"]{--hso-theme-muted:#e2eaf5;--hso-theme-border:rgba(237,244,255,.46)}
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details,
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal{border-width:2px}
  body.dashboard-page[data-hso-theme="liquid-glass"] button:focus-visible,
  body.dashboard-page[data-hso-theme="liquid-glass"] a:focus-visible,
  body.dashboard-page[data-hso-theme="liquid-glass"] input:focus-visible,
  body.dashboard-page[data-hso-theme="liquid-glass"] select:focus-visible,
  body.dashboard-page[data-hso-theme="liquid-glass"] summary:focus-visible{outline-width:4px;outline-offset:3px}
}
@media(prefers-reduced-motion:reduce){
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details,
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal,
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-tab,
  body.dashboard-page[data-hso-theme="liquid-glass"] button,
  body.dashboard-page[data-hso-theme="liquid-glass"] a{transition:none!important}
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger:hover,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger:active{transform:none!important}
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar:after,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-trigger:after,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details:before{display:none}
}
@media(hover:hover){
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-tab:hover{background:rgba(226,237,252,.07);color:var(--hso-theme-text)}
}
@media(max-width:680px){
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar{min-height:60px;border-radius:21px}
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal{border-radius:23px}
}
@supports not (backdrop-filter:blur(1px)){
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-topbar,
  body.dashboard-page[data-hso-theme="liquid-glass"] .dashboard-account-details,
  body.dashboard-page[data-hso-theme="liquid-glass"] .account-modal{background:#111e32}
}

`;
