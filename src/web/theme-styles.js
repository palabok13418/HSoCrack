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
 border-radius:16px;background:repeating-linear-gradient(180deg,rgba(255,255,255,.11) 0 1px,transparent 1px 3px),linear-gradient(180deg,#bfeaff 0%,#5da8dc 18%,#267ab9 50%,#15558d 52%,#2e83bd 76%,#124a7f 100%);
 box-shadow:0 12px 30px rgba(0,28,66,.36),inset 0 1px 1px #fff,inset 0 -2px 4px rgba(0,28,62,.52)
}
body.dashboard-page[data-hso-theme="aqua"] .dashboard-card,body.dashboard-page[data-hso-theme="aqua"] .account-modal,
body.dashboard-page[data-hso-theme="aqua"] .account-detail-card{
 border-radius:19px;background:linear-gradient(180deg,rgba(173,220,248,.22),rgba(29,80,122,.94) 28%,rgba(8,43,78,.98));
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
 --hso-theme-shadow:0 8px 24px rgba(0,0,0,.2);--hso-theme-radius:12px;--hso-theme-control-radius:8px;
 --hso-theme-control-bg:#142238;--hso-theme-control-text:#f1f5fb
}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-topbar{
 border-radius:12px;background:var(--hso-theme-surface);backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 3px 12px rgba(0,0,0,.18)
}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-card,body.dashboard-page[data-hso-theme="fluent"] .account-modal,
body.dashboard-page[data-hso-theme="fluent"] .account-detail-card{border-radius:10px;background:#1c2a3e;box-shadow:0 3px 12px rgba(0,0,0,.17)}
body.dashboard-page[data-hso-theme="fluent"] .dashboard-account-details{
 border-radius:10px;border-color:rgba(220,235,255,.26);background:rgba(23,37,57,.78);
 backdrop-filter:blur(30px) saturate(145%);-webkit-backdrop-filter:blur(30px) saturate(145%)
}
body.dashboard-page[data-hso-theme="fluent"] .account-tab{border-radius:8px}
body.dashboard-page[data-hso-theme="fluent"] .account-tab[aria-selected="true"]{
 border-color:rgba(128,185,255,.25);border-left:3px solid #80b9ff;background:rgba(128,185,255,.14);color:#f1f5fb;box-shadow:none
}
body.dashboard-page[data-hso-theme="fluent"] .grades-button,
body.dashboard-page[data-hso-theme="fluent"] .customization-reset{border-radius:6px}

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
 --hso-theme-radius:9px;--hso-theme-control-radius:6px;--hso-theme-control-bg:rgba(4,12,26,.8);--hso-theme-control-text:#eaffff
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
 --hso-theme-radius:4px;--hso-theme-control-radius:3px;--hso-theme-control-bg:#04170f;--hso-theme-control-text:#c5ffd9
}
body.dashboard-page[data-hso-theme="retro-terminal"] *{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono",monospace!important}
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-card,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-modal,
body.dashboard-page[data-hso-theme="retro-terminal"] .dashboard-account-details,
body.dashboard-page[data-hso-theme="retro-terminal"] .account-detail-card,
body.dashboard-page[data-hso-theme="retro-terminal"] .jupiter-connection{
 border:1px solid rgba(115,255,170,.44);border-radius:4px;background:#061b14;box-shadow:0 0 18px rgba(0,255,130,.07);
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
 border-radius:3px;text-transform:uppercase;letter-spacing:.035em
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

`;
