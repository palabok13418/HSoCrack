export const HSO_THEME_REDESIGN_STYLES = String.raw`/* HSoCrack redesign: distinct style systems for all twelve appearance choices. */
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
body.dashboard-page[data-hso-theme] .customization-credit,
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
body.dashboard-page[data-hso-theme] .grades-button,
body.dashboard-page[data-hso-theme] .account-footer-button,body.dashboard-page[data-hso-theme] .dashboard-logout,
body.dashboard-page[data-hso-theme] .customization-reset,body.dashboard-page[data-hso-theme] .account-settings-trigger,
body.dashboard-page[data-hso-theme] .account-modal-close{
 min-height:42px;border:1px solid var(--hso-theme-border);border-radius:var(--hso-theme-control-radius);
 background:var(--hso-theme-control-bg);color:var(--hso-theme-control-text);box-shadow:none;
 transition:background-color .2s ease,border-color .2s ease,color .2s ease,transform .2s ease,box-shadow .2s ease
}
body.dashboard-page[data-hso-theme] .grades-button.primary,body.dashboard-page[data-hso-theme] #jupiter-save{border-color:transparent;background:var(--hso-theme-accent);color:var(--hso-theme-on-accent)}
body.dashboard-page[data-hso-theme] .grades-button:hover,
body.dashboard-page[data-hso-theme] .account-footer-button:hover,body.dashboard-page[data-hso-theme] .customization-reset:hover,
body.dashboard-page[data-hso-theme] .account-settings-trigger:hover,body.dashboard-page[data-hso-theme] .account-modal-close:hover{
 border-color:var(--hso-theme-accent);background:color-mix(in srgb,var(--hso-theme-control-bg) 70%,var(--hso-theme-accent) 30%)
}
body.dashboard-page[data-hso-theme] .dashboard-logout:hover{border-color:#ef8791;background:rgba(173,48,64,.18)}
body.dashboard-page[data-hso-theme] .customization-control,body.dashboard-page[data-hso-theme] .jupiter-connection-form input{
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

/* Liquid Glass visuals and material tokens live in assets/web/liquid-glass-system.css. */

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
body.dashboard-page[data-hso-theme="neumorphism"] .jupiter-connection-form input{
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
body.dashboard-page[data-hso-theme="frutiger-aero"] #jupiter-save{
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
body.dashboard-page[data-hso-theme="frutiger-aero"] #jupiter-save:hover{background:linear-gradient(180deg,#fff,#edffd8 14%,#d5fa92 48%,#8bd747 52%,#4ba736);color:#174d31}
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




/* Shared chrome refinements: unframed brand/avatar imagery and a quiet close control. */
body.dashboard-page[data-hso-theme] .dashboard-app-icon{
 border:0!important;box-shadow:none!important;background:transparent!important;border-radius:22%!important;
}
body.dashboard-page[data-hso-theme] .dashboard-app-icon img{
 border:0!important;border-radius:22%!important;box-shadow:none!important;
}
body.dashboard-page[data-hso-theme] .dashboard-brand-logo{
 border:0!important;outline:0!important;box-shadow:none!important;
}
body.dashboard-page[data-hso-theme] .dashboard-account-trigger{
 width:50px;height:50px;padding:0!important;border:0!important;outline-offset:4px;
 background:transparent!important;box-shadow:none!important;
}
body.dashboard-page[data-hso-theme] .dashboard-account-trigger:before{
 border:0!important;box-shadow:none!important;
}
body.dashboard-page[data-hso-theme] .dashboard-account-avatar,
body.dashboard-page[data-hso-theme] .dashboard-account-avatar-fallback{
 border:0!important;box-shadow:none!important;
}
body.dashboard-page[data-hso-theme] .account-modal-close{
 width:46.2px!important;height:46.2px!important;flex:0 0 46.2px!important;
 border:0!important;background:transparent!important;box-shadow:none!important;
 transform:none;transition:transform .22s ease,background-color .22s ease!important;
}
body.dashboard-page[data-hso-theme] .account-modal-close:hover{
 border:0!important;background:rgba(255,255,255,.08)!important;transform:scale(1.05)!important;
}
body.dashboard-page[data-hso-theme] .account-modal-close img{width:20.9px;height:20.9px}


/* Human-crafted appearance menus: generous previews, clear choices, and a distinct material for every theme. */
body.dashboard-page[data-hso-theme] .hso-select-wrap{position:relative;display:block;width:100%;min-width:0}
body.dashboard-page[data-hso-theme] .hso-native-select{position:absolute!important;width:1px!important;height:1px!important;min-height:0!important;margin:0!important;padding:0!important;opacity:0!important;pointer-events:none!important;clip-path:inset(50%)!important;appearance:none!important}
body.dashboard-page[data-hso-theme] .hso-select-trigger{
 width:100%;min-width:0;min-height:52px;padding:10px 15px;display:flex;align-items:center;justify-content:space-between;gap:14px;
 border:1px solid var(--hso-theme-border);border-radius:var(--hso-theme-control-radius);background:var(--hso-theme-control-bg);
 color:var(--hso-theme-control-text);box-shadow:inset 0 1px 0 rgba(255,255,255,.09);font-size:13px;font-weight:620;line-height:1.35;text-align:left;cursor:pointer;
 transition:border-color .2s ease,background .2s ease,box-shadow .2s ease,transform .2s ease
}
body.dashboard-page[data-hso-theme] .hso-select-trigger:hover,
body.dashboard-page[data-hso-theme] .hso-select-wrap.is-open .hso-select-trigger{border-color:var(--hso-theme-accent);background:color-mix(in srgb,var(--hso-theme-control-bg) 82%,var(--hso-theme-accent) 18%);box-shadow:inset 0 1px 0 rgba(255,255,255,.11),0 4px 16px rgba(0,0,0,.1)}
body.dashboard-page[data-hso-theme] .hso-select-trigger:active{transform:scale(.992)}
body.dashboard-page[data-hso-theme] .hso-select-trigger:focus-visible{outline:2px solid var(--hso-theme-accent-strong);outline-offset:3px}
body.dashboard-page[data-hso-theme] .hso-select-trigger-value{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
body.dashboard-page[data-hso-theme] .hso-select-chevron{width:9px;height:9px;flex:0 0 9px;margin:0 2px 4px 0;border-right:1.8px solid currentColor;border-bottom:1.8px solid currentColor;opacity:.76;transform:rotate(45deg);transition:transform .22s cubic-bezier(.2,.75,.25,1),opacity .2s ease}
body.dashboard-page[data-hso-theme] .hso-select-wrap.is-open .hso-select-chevron{margin-bottom:-4px;transform:rotate(225deg);opacity:1}
body.dashboard-page[data-hso-theme] .hso-select-menu{
 position:fixed;z-index:120;min-width:0;display:grid;gap:12px;padding:14px;overflow:hidden;border:1px solid var(--hso-theme-border);border-radius:var(--hso-theme-radius);
 background:var(--hso-theme-elevated);color:var(--hso-theme-text);box-shadow:var(--hso-theme-shadow);backdrop-filter:var(--hso-theme-glass);-webkit-backdrop-filter:var(--hso-theme-glass);isolation:isolate;
 animation:hso-select-menu-enter .2s cubic-bezier(.2,.75,.25,1) both
}
body.dashboard-page[data-hso-theme] .hso-select-menu--background,
body.dashboard-page[data-hso-theme] .hso-select-menu--font{grid-template-rows:auto auto minmax(0,1fr)}
body.dashboard-page[data-hso-theme] .hso-select-menu--generic{grid-template-rows:minmax(0,1fr)}
body.dashboard-page[data-hso-theme] .hso-select-menu[data-side="above"]{transform-origin:bottom center}
body.dashboard-page[data-hso-theme] .hso-select-menu[data-side="below"]{transform-origin:top center}
body.dashboard-page[data-hso-theme] .hso-select-menu[hidden]{display:none!important}
body.dashboard-page[data-hso-theme] .hso-select-menu-intro{display:grid;gap:4px;padding:1px 3px 0}
body.dashboard-page[data-hso-theme] .hso-select-menu-kicker{color:var(--hso-theme-accent);font-size:10px;font-weight:760;letter-spacing:.13em;line-height:1.2;text-transform:uppercase}
body.dashboard-page[data-hso-theme] .hso-select-menu-title{color:var(--hso-theme-text);font-size:17px;font-weight:720;letter-spacing:-.035em;line-height:1.2}
body.dashboard-page[data-hso-theme] .hso-select-menu-copy{max-width:38em;color:var(--hso-theme-muted);font-size:12px;font-weight:450;line-height:1.45}
body.dashboard-page[data-hso-theme] .hso-select-preview{min-width:0;display:grid;gap:9px;padding:11px;border:1px solid var(--hso-theme-border);border-radius:calc(var(--hso-theme-control-radius) + 3px);background:color-mix(in srgb,var(--hso-theme-control-bg) 82%,transparent)}
body.dashboard-page[data-hso-theme] .hso-select-preview-header{display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0}
body.dashboard-page[data-hso-theme] .hso-select-preview-eyebrow{flex:0 0 auto;color:var(--hso-theme-accent);font-size:9px;font-weight:780;letter-spacing:.14em;line-height:1.2}
body.dashboard-page[data-hso-theme] .hso-select-preview-title{min-width:0;overflow:hidden;color:var(--hso-theme-text);font-size:13px;font-weight:720;letter-spacing:-.01em;text-align:right;text-overflow:ellipsis;white-space:nowrap}
body.dashboard-page[data-hso-theme] .hso-select-preview-stage{position:relative;width:100%;height:152px;min-height:152px;overflow:hidden;isolation:isolate;border:1px solid color-mix(in srgb,var(--hso-theme-border) 74%,var(--hso-theme-accent) 26%);border-radius:calc(var(--hso-theme-control-radius) - 2px);background:var(--hso-background-color,#0e1729)}
body.dashboard-page[data-hso-theme] .hso-select-preview-stage canvas,
body.dashboard-page[data-hso-theme] .hso-select-preview-stage>div{position:absolute!important;inset:0!important;width:100%!important;height:100%!important}
body.dashboard-page[data-hso-theme] .hso-select-preview-copy{display:block;color:var(--hso-theme-muted);font-size:11px;line-height:1.45}
body.dashboard-page[data-hso-theme] .hso-font-preview-specimen{box-sizing:border-box;display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px;color:var(--hso-theme-text);font-family:var(--hso-preview-font,var(--hso-site-font,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif))!important;text-align:center}
body.dashboard-page[data-hso-theme] .hso-font-preview-large{display:block;font-size:48px;font-weight:500;letter-spacing:-.075em;line-height:1}
body.dashboard-page[data-hso-theme] .hso-font-preview-reading{display:block;max-width:28em;color:var(--hso-theme-muted);font-size:12px;font-weight:400;letter-spacing:0;line-height:1.45}
body.dashboard-page[data-hso-theme] .hso-select-options{display:grid;align-content:start;gap:5px;min-height:0;overflow-x:hidden;overflow-y:auto;padding:1px 3px 3px 1px;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--hso-theme-border) transparent}
body.dashboard-page[data-hso-theme] .hso-select-options::-webkit-scrollbar{width:7px}
body.dashboard-page[data-hso-theme] .hso-select-options::-webkit-scrollbar-thumb{border:2px solid transparent;border-radius:99px;background:var(--hso-theme-border);background-clip:padding-box}
body.dashboard-page[data-hso-theme] .hso-select-option{position:relative;width:100%;min-width:0;min-height:53px;padding:9px 11px;display:flex;align-items:center;justify-content:space-between;gap:14px;border:1px solid transparent;border-radius:var(--hso-theme-control-radius);background:transparent;color:var(--hso-theme-text);font-size:13px;font-weight:600;line-height:1.3;text-align:left;cursor:pointer;transition:background .18s ease,border-color .18s ease,transform .18s ease,box-shadow .18s ease}
body.dashboard-page[data-hso-theme] .hso-select-option:hover{transform:translateY(-1px)}
body.dashboard-page[data-hso-theme] .hso-select-option:focus-visible{outline:2px solid var(--hso-theme-accent-strong);outline-offset:1px}
body.dashboard-page[data-hso-theme] .hso-select-option[aria-selected="true"]{border-color:color-mix(in srgb,var(--hso-theme-border) 62%,var(--hso-theme-accent) 38%);background:color-mix(in srgb,var(--hso-theme-control-bg) 76%,var(--hso-theme-accent) 24%);box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}
body.dashboard-page[data-hso-theme] .hso-select-option-copy{min-width:0;display:grid;gap:3px}
body.dashboard-page[data-hso-theme] .hso-select-option-title{min-width:0;overflow-wrap:anywhere;color:inherit;font-size:13px;font-weight:650;line-height:1.25}
body.dashboard-page[data-hso-theme] .hso-select-option-description{display:block;max-width:31em;color:var(--hso-theme-muted);font-size:11px;font-weight:430;line-height:1.35}
body.dashboard-page[data-hso-theme] .hso-select-option-trailing{flex:0 0 auto;display:flex;align-items:center;justify-content:flex-end;gap:10px}
body.dashboard-page[data-hso-theme] .hso-select-option-check{width:19px;height:19px;flex:0 0 19px;display:grid;place-items:center;border:1px solid var(--hso-theme-border);border-radius:50%;color:var(--hso-theme-on-accent);background:var(--hso-theme-accent);font-size:11px;font-weight:850;line-height:1;opacity:0;transform:scale(.78);transition:opacity .16s ease,transform .16s ease}
body.dashboard-page[data-hso-theme] .hso-select-option[aria-selected="true"] .hso-select-option-check{opacity:1;transform:scale(1)}
body.dashboard-page[data-hso-theme] .hso-select-option-sample{display:block;min-width:72px;color:var(--hso-theme-text);font-size:15px;font-weight:500;line-height:1.25;text-align:right;font-family:var(--hso-preview-font,var(--hso-site-font,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif))!important}

/* Material 3. */
body.dashboard-page[data-hso-theme="material-3"] .hso-select-menu{border-radius:28px;box-shadow:0 16px 38px rgba(0,0,0,.32)}
body.dashboard-page[data-hso-theme="material-3"] .hso-select-preview{border-radius:22px;background:#303149}
body.dashboard-page[data-hso-theme="material-3"] .hso-select-option{border-radius:17px}
body.dashboard-page[data-hso-theme="material-3"] .hso-select-option[aria-selected="true"]{background:#403b59;border-color:rgba(208,188,255,.35)}

/* Frutiger Aero. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .hso-select-menu{border-color:rgba(204,248,255,.62);background:linear-gradient(145deg,rgba(113,204,235,.34),rgba(5,53,91,.96));box-shadow:0 22px 50px rgba(0,53,98,.46),inset 1px 1px 2px rgba(255,255,255,.74);backdrop-filter:blur(22px) saturate(175%);-webkit-backdrop-filter:blur(22px) saturate(175%)}
body.dashboard-page[data-hso-theme="frutiger-aero"] .hso-select-preview{border-color:rgba(210,249,255,.5);background:rgba(4,73,114,.46)}
body.dashboard-page[data-hso-theme="frutiger-aero"] .hso-select-option{border-radius:999px}
body.dashboard-page[data-hso-theme="frutiger-aero"] .hso-select-option[aria-selected="true"]{background:linear-gradient(180deg,rgba(242,255,255,.26),rgba(66,184,226,.24));border-color:rgba(226,251,255,.68)}

/* Y2K. */
body.dashboard-page[data-hso-theme="y2k"] .hso-select-menu{border-color:rgba(244,238,255,.6);background:linear-gradient(145deg,#555a76 0%,#252a46 27%,#151a31 54%,#515671 77%,#252a42 100%);box-shadow:0 22px 50px rgba(0,0,0,.5),inset 0 1px 1px rgba(255,255,255,.78)}
body.dashboard-page[data-hso-theme="y2k"] .hso-select-preview{background:linear-gradient(145deg,rgba(255,255,255,.12),rgba(28,32,55,.68));border-color:rgba(240,232,255,.46)}
body.dashboard-page[data-hso-theme="y2k"] .hso-select-option[aria-selected="true"]{background:linear-gradient(105deg,rgba(235,211,255,.22),rgba(181,197,255,.15));border-color:rgba(244,232,255,.58)}

/* Aqua. */
body.dashboard-page[data-hso-theme="aqua"] .hso-select-menu{border-color:rgba(230,250,255,.68);background:repeating-linear-gradient(180deg,rgba(255,255,255,.045) 0 1px,transparent 1px 4px),linear-gradient(180deg,#3f79a8,#173f68 54%,#0b2d50);box-shadow:0 18px 42px rgba(0,24,59,.48),inset 0 1px 1px rgba(255,255,255,.78)}
body.dashboard-page[data-hso-theme="aqua"] .hso-select-preview{background:linear-gradient(180deg,rgba(174,224,252,.18),rgba(7,43,76,.58));border-color:rgba(224,247,255,.55)}
body.dashboard-page[data-hso-theme="aqua"] .hso-select-option[aria-selected="true"]{background:linear-gradient(180deg,rgba(220,246,255,.2),rgba(34,132,192,.36));border-color:rgba(240,252,255,.76)}

/* Material 3 Glass. */
body.dashboard-page[data-hso-theme="material-3-glass"] .hso-select-menu{border-color:rgba(235,224,255,.48);background:linear-gradient(145deg,rgba(89,81,128,.88),rgba(25,29,57,.94));box-shadow:0 22px 56px rgba(11,8,34,.4),inset 1px 1px 2px rgba(255,255,255,.42);backdrop-filter:blur(25px) saturate(170%);-webkit-backdrop-filter:blur(25px) saturate(170%)}
body.dashboard-page[data-hso-theme="material-3-glass"] .hso-select-preview{background:rgba(18,17,41,.36);border-color:rgba(231,220,255,.42)}
body.dashboard-page[data-hso-theme="material-3-glass"] .hso-select-option[aria-selected="true"]{background:linear-gradient(120deg,rgba(228,199,255,.2),rgba(167,155,220,.17));border-color:rgba(255,255,255,.48)}

/* Fluent. */
body.dashboard-page[data-hso-theme="fluent"] .hso-select-menu{border-radius:10px;background:rgba(25,41,63,.96);border-color:rgba(218,232,250,.22);box-shadow:0 16px 42px rgba(0,0,0,.36);backdrop-filter:blur(24px) saturate(150%);-webkit-backdrop-filter:blur(24px) saturate(150%)}
body.dashboard-page[data-hso-theme="fluent"] .hso-select-option{border-radius:5px}
body.dashboard-page[data-hso-theme="fluent"] .hso-select-option[aria-selected="true"]{border-left:3px solid #80b9ff;border-radius:4px;background:rgba(128,185,255,.14);box-shadow:none}

/* Neumorphism. */
body.dashboard-page[data-hso-theme="neumorphism"] .hso-select-menu{border-color:rgba(220,235,255,.09);background:var(--hso-background-color,#0e1729);box-shadow:12px 12px 28px rgba(0,0,0,.38),-8px -8px 22px rgba(190,215,245,.08);backdrop-filter:none;-webkit-backdrop-filter:none}
body.dashboard-page[data-hso-theme="neumorphism"] .hso-select-preview{border-color:rgba(220,235,255,.06);background:var(--hso-background-color,#0e1729);box-shadow:inset 5px 5px 10px rgba(0,0,0,.3),inset -5px -5px 10px rgba(190,215,245,.07)}
body.dashboard-page[data-hso-theme="neumorphism"] .hso-select-option{box-shadow:none}
body.dashboard-page[data-hso-theme="neumorphism"] .hso-select-option[aria-selected="true"]{border-color:rgba(220,235,255,.08);background:var(--hso-background-color,#0e1729);box-shadow:inset 4px 4px 8px rgba(0,0,0,.28),inset -4px -4px 8px rgba(190,215,245,.07)}

/* Minimal. */
body.dashboard-page[data-hso-theme="minimal"] .hso-select-menu{border-radius:13px;background:#171f29;box-shadow:0 14px 28px rgba(0,0,0,.24);backdrop-filter:none;-webkit-backdrop-filter:none}
body.dashboard-page[data-hso-theme="minimal"] .hso-select-preview{border-radius:9px;background:#101720}
body.dashboard-page[data-hso-theme="minimal"] .hso-select-option{border-radius:7px}
body.dashboard-page[data-hso-theme="minimal"] .hso-select-option:hover{transform:none}
body.dashboard-page[data-hso-theme="minimal"] .hso-select-option[aria-selected="true"]{background:rgba(226,235,245,.08);border-color:rgba(226,235,245,.16);box-shadow:none}

/* Cyberpunk. */
body.dashboard-page[data-hso-theme="cyberpunk"] .hso-select-menu{border-color:rgba(0,239,255,.55);background:linear-gradient(135deg,#081628,#11172b 62%,#201226);box-shadow:0 0 0 1px rgba(0,230,255,.11),0 20px 48px rgba(0,0,0,.54),0 0 28px rgba(0,219,255,.14)}
body.dashboard-page[data-hso-theme="cyberpunk"] .hso-select-menu-intro{border-left:2px solid #00eaff;padding-left:10px}
body.dashboard-page[data-hso-theme="cyberpunk"] .hso-select-option[aria-selected="true"]{background:linear-gradient(100deg,rgba(0,234,255,.16),rgba(255,0,191,.12));border-color:rgba(0,234,255,.54);box-shadow:inset 0 0 14px rgba(0,225,255,.06)}
body.dashboard-page[data-hso-theme="cyberpunk"] .hso-select-preview-stage{border-color:rgba(0,234,255,.46)}

/* Retro Terminal. */
body.dashboard-page[data-hso-theme="retro-terminal"] .hso-select-menu{border-radius:0;background:#061b14;box-shadow:0 0 22px rgba(0,255,130,.1);backdrop-filter:none;-webkit-backdrop-filter:none}
body.dashboard-page[data-hso-theme="retro-terminal"] .hso-select-menu-title,
body.dashboard-page[data-hso-theme="retro-terminal"] .hso-select-preview-title{font-size:13px;letter-spacing:.02em;text-transform:uppercase}
body.dashboard-page[data-hso-theme="retro-terminal"] .hso-select-preview,
body.dashboard-page[data-hso-theme="retro-terminal"] .hso-select-preview-stage{border-radius:0;background:#04170f}
body.dashboard-page[data-hso-theme="retro-terminal"] .hso-select-option{border-radius:0}
body.dashboard-page[data-hso-theme="retro-terminal"] .hso-select-option[aria-selected="true"]{border:1px solid rgba(102,255,159,.62);background:rgba(46,255,135,.12);box-shadow:inset 0 0 12px rgba(0,255,130,.07)}
body.dashboard-page[data-hso-theme] .hso-select-option-sample{font-size:14px}

@keyframes hso-select-menu-enter{from{opacity:0;translate:0 5px;scale:.985}to{opacity:1;translate:0 0;scale:1}}
@media(max-width:560px){
 body.dashboard-page[data-hso-theme] .hso-select-menu{padding:11px;gap:10px}
 body.dashboard-page[data-hso-theme] .hso-select-preview-stage{height:130px;min-height:130px}
 body.dashboard-page[data-hso-theme] .hso-select-menu-title{font-size:16px}
 body.dashboard-page[data-hso-theme] .hso-select-option{min-height:50px;padding:8px 9px}
}
@media(prefers-reduced-motion:reduce){
 body.dashboard-page[data-hso-theme] .hso-select-trigger,
 body.dashboard-page[data-hso-theme] .hso-select-chevron,
 body.dashboard-page[data-hso-theme] .hso-select-option,
 body.dashboard-page[data-hso-theme] .hso-select-option-check,
 body.dashboard-page[data-hso-theme] .hso-select-menu{animation:none!important;transition:none!important;translate:none!important;scale:1!important}
}
@media(prefers-reduced-transparency:reduce){body.dashboard-page[data-hso-theme] .hso-select-menu{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
/* The actual scene is the preview; typography stays in its per-option font samples. */
body.dashboard-page[data-hso-theme] .hso-select-menu--background{grid-template-rows:176px minmax(0,1fr)}
body.dashboard-page[data-hso-theme] .hso-select-menu--font{grid-template-rows:minmax(0,1fr)}
body.dashboard-page[data-hso-theme] .hso-select-preview-stage{width:100%;height:176px;min-height:176px;border-radius:calc(var(--hso-theme-control-radius) + 3px);background:var(--hso-background-color,#0e1729)}
body.dashboard-page[data-hso-theme] .hso-select-menu--background .hso-select-option{min-height:43px;padding:8px 11px}
body.dashboard-page[data-hso-theme] .hso-select-menu--font .hso-select-options{min-height:0}
@media(max-width:560px){body.dashboard-page[data-hso-theme] .hso-select-menu--background{grid-template-rows:148px minmax(0,1fr)}body.dashboard-page[data-hso-theme] .hso-select-preview-stage{height:148px;min-height:148px}}




body.dashboard-page[data-hso-theme] .account-modal-sidebar{
 min-width:0;min-height:0;display:flex;flex-direction:column;align-items:stretch;
 justify-content:flex-start!important;gap:8px!important;background:transparent
}
body.dashboard-page[data-hso-theme] .account-modal-title{
 position:relative;top:auto;left:auto;z-index:2;display:block;flex:0 0 auto;max-width:100%;
 margin:0!important;font-size:clamp(18px,1.5vw,22px);line-height:1.15;color:var(--hso-theme-text);
 letter-spacing:-.04em;pointer-events:none;
}
body.dashboard-page[data-hso-theme] .account-modal-nav{
 flex:0 0 auto;align-self:stretch;margin:0!important;
}
body.dashboard-page[data-hso-theme] .account-modal-close{
 position:absolute;top:17px;right:24px;z-index:3;width:46px!important;height:46px!important;flex:0 0 46px!important;
 min-width:42px!important;min-height:42px!important;border:1px solid var(--hso-theme-border)!important;
 border-radius:var(--hso-theme-control-radius)!important;background:var(--hso-theme-control-bg)!important;
 color:var(--hso-theme-control-text)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 5px 16px rgba(0,0,0,.15)!important;
}
body.dashboard-page[data-hso-theme] .account-modal-close:hover{
 border-color:var(--hso-theme-accent)!important;background:color-mix(in srgb,var(--hso-theme-control-bg) 76%,var(--hso-theme-accent) 24%)!important;transform:translateY(-1px) scale(1.035)!important;
}
@media(max-width:680px){
 body.dashboard-page[data-hso-theme] .account-modal-title{top:18px;left:18px}
 body.dashboard-page[data-hso-theme] .account-modal-close{top:12px;right:14px}
}
@media(max-width:320px){
 body.dashboard-page[data-hso-theme] .account-modal-title{top:14px;left:12px;font-size:18px}
 body.dashboard-page[data-hso-theme] .account-modal-close{top:9px;right:10px;width:38px!important;height:38px!important;min-width:38px!important;min-height:38px!important}
}
body.dashboard-page[data-hso-theme] .wallpaper-modal{
 position:relative;isolation:isolate;border:1px solid var(--hso-theme-border);border-radius:var(--hso-theme-radius);
 background:var(--hso-theme-surface);color:var(--hso-theme-text);box-shadow:var(--hso-theme-shadow);
 -webkit-backdrop-filter:var(--hso-theme-glass);backdrop-filter:var(--hso-theme-glass);overflow:hidden;
}
body.dashboard-page[data-hso-theme] .wallpaper-modal:before{
 content:"";position:absolute;inset:0;z-index:0;pointer-events:none;border-radius:inherit;
 background:linear-gradient(118deg,rgba(255,255,255,.16),transparent 32%,transparent 72%,rgba(255,255,255,.055));
}
body.dashboard-page[data-hso-theme] .wallpaper-grid{position:relative;z-index:1;}
body.dashboard-page[data-hso-theme] .wallpaper-modal-close{
 z-index:2;border:1px solid var(--hso-theme-border)!important;border-radius:var(--hso-theme-control-radius)!important;
 background:var(--hso-theme-control-bg)!important;color:var(--hso-theme-control-text)!important;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 5px 16px rgba(0,0,0,.15)!important;
}
body.dashboard-page[data-hso-theme] .wallpaper-modal-close:hover{
 border-color:var(--hso-theme-accent)!important;background:color-mix(in srgb,var(--hso-theme-control-bg) 76%,var(--hso-theme-accent) 24%)!important;transform:translateY(-1px) scale(1.035)!important;
}
body.dashboard-page[data-hso-theme] .wallpaper-grid{
 grid-template-columns:repeat(auto-fill,minmax(min(100%,210px),1fr));grid-auto-flow:row;grid-auto-rows:max-content;align-content:start;align-items:start;justify-content:space-evenly;
 gap:20px;padding:60px 28px 28px;
}
body.dashboard-page[data-hso-theme] .wallpaper-choice{
 border:1px solid var(--hso-theme-border);border-radius:min(var(--hso-theme-control-radius),18px);background:var(--hso-theme-control-bg);
}
body.dashboard-page[data-hso-theme] .wallpaper-choice[aria-pressed="true"]{
 border-color:var(--hso-theme-accent-strong);box-shadow:0 0 0 2px color-mix(in srgb,var(--hso-theme-accent) 36%,transparent),0 10px 25px rgba(0,0,0,.24);
}
@media(max-width:560px){
 body.dashboard-page[data-hso-theme] .wallpaper-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,126px),1fr));grid-auto-flow:row;grid-auto-rows:max-content;gap:14px;padding:58px 16px 18px;}
}
/* DORFic — daylight, orange, red, futurism, graphic: sharp industrial optimism. */
body.dashboard-page[data-hso-theme="dorfic"]{
 --hso-theme-text:#202a34;--hso-theme-muted:#66717c;--hso-theme-surface:#f2f4f6;--hso-theme-elevated:#fff;
 --hso-theme-border:#cbd1d7;--hso-theme-accent:#ff6500;--hso-theme-accent-strong:#e84a16;--hso-theme-on-accent:#fff;
 --hso-theme-shadow:0 8px 18px rgba(26,38,50,.075);--hso-theme-radius:7px;--hso-theme-control-radius:5px;
 --hso-theme-control-bg:#fff;--hso-theme-control-text:#202a34;--hso-theme-glass:none;--hso-theme-highlight:none;
 color:#202a34;background:linear-gradient(180deg,#fff 0%,#f7f8f9 32%,#edf0f2 100%)
}
body.dashboard-page[data-hso-theme="dorfic"] #hso-background-root,
body.dashboard-page[data-hso-theme="dorfic"] #heatwave-canvas{opacity:.055!important;filter:grayscale(1) saturate(0)}
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-topbar,
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-card,
body.dashboard-page[data-hso-theme="dorfic"] .account-modal,
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-account-details,
body.dashboard-page[data-hso-theme="dorfic"] .account-detail-card,
body.dashboard-page[data-hso-theme="dorfic"] .jupiter-connection{
 border:1px solid #cbd1d7;border-radius:7px;background:#fff;color:#202a34;
 box-shadow:0 8px 20px rgba(25,38,50,.075);backdrop-filter:none;-webkit-backdrop-filter:none
}
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-topbar{
 border-top:4px solid #ff6500;border-bottom:1px solid #bfc7ce;background:linear-gradient(180deg,#fff,#f0f2f4)
}
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-topbar:before,
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-card:before,
body.dashboard-page[data-hso-theme="dorfic"] .account-modal:before,
body.dashboard-page[data-hso-theme="dorfic"] .account-detail-card:before{
 background:linear-gradient(115deg,rgba(255,255,255,.72),transparent 42%);box-shadow:inset 0 1px 0 rgba(255,255,255,.7)
}
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-heading h1,
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-card-title,
body.dashboard-page[data-hso-theme="dorfic"] .account-modal-title,
body.dashboard-page[data-hso-theme="dorfic"] .account-section-heading,
body.dashboard-page[data-hso-theme="dorfic"] .account-detail-title,
body.dashboard-page[data-hso-theme="dorfic"] .account-detail-value{color:#202a34;text-shadow:none}
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-card-kicker{
 color:#e84a16;letter-spacing:.14em;font-weight:800;text-transform:uppercase
}
body.dashboard-page[data-hso-theme="dorfic"] .account-section-description,
body.dashboard-page[data-hso-theme="dorfic"] .account-detail-note,
body.dashboard-page[data-hso-theme="dorfic"] .account-feature-status,
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-account-username{color:#66717c}
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-account-name{color:#202a34;text-shadow:none}
body.dashboard-page[data-hso-theme="dorfic"] .account-modal-sidebar{
 border-right:1px solid #cbd1d7;background:linear-gradient(180deg,#fff,#edf0f2)
}
body.dashboard-page[data-hso-theme="dorfic"] .account-tab{
 border:1px solid transparent;border-radius:5px;background:transparent;color:#596571;font-weight:650;box-shadow:none
}
body.dashboard-page[data-hso-theme="dorfic"] .account-tab:before{display:none}
body.dashboard-page[data-hso-theme="dorfic"] .account-tab[aria-selected="true"]{
 border-color:#d94e0b;background:#ff6500;color:#fff;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 3px 8px rgba(210,75,10,.18)
}
body.dashboard-page[data-hso-theme="dorfic"] .grades-button,
body.dashboard-page[data-hso-theme="dorfic"] .grades-upload-label,
body.dashboard-page[data-hso-theme="dorfic"] .account-footer-button,
body.dashboard-page[data-hso-theme="dorfic"] .customization-reset,
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-logout,
body.dashboard-page[data-hso-theme="dorfic"] .account-settings-trigger,
body.dashboard-page[data-hso-theme="dorfic"] .account-modal-close{
 border:1px solid #bfc7ce;border-radius:5px;background:linear-gradient(180deg,#fff,#e9edf0);
 color:#27323c;box-shadow:0 2px 4px rgba(32,44,56,.08),inset 0 1px 0 #fff
}
body.dashboard-page[data-hso-theme="dorfic"] .grades-button.primary,
body.dashboard-page[data-hso-theme="dorfic"] #jupiter-save{
 border-color:#e84a16;background:linear-gradient(180deg,#ff7b29,#ff6500 60%,#e84a16);
 color:#fff;box-shadow:0 4px 9px rgba(232,74,22,.2),inset 0 1px 0 rgba(255,255,255,.3)
}
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-logout:hover,
body.dashboard-page[data-hso-theme="dorfic"] .jupiter-disconnect:hover{
 border-color:#bd2925;background:#fff0ee;color:#b32420
}
body.dashboard-page[data-hso-theme="dorfic"] .customization-control,
body.dashboard-page[data-hso-theme="dorfic"] .jupiter-connection-form input,
body.dashboard-page[data-hso-theme="dorfic"] .grade-edit-row input{
 border:1px solid #bfc7ce;border-radius:5px;background:#fff;color:#202a34;box-shadow:inset 0 1px 2px rgba(24,37,49,.07)
}
body.dashboard-page[data-hso-theme="dorfic"] .customization-field{color:#4b5660}
body.dashboard-page[data-hso-theme="dorfic"] .customization-theme-choice{
 border:1px solid #cbd1d7;border-radius:5px;background:#fff;box-shadow:0 2px 7px rgba(28,40,52,.05)
}
body.dashboard-page[data-hso-theme="dorfic"] .customization-theme-choice[aria-pressed="true"]{
 border-color:#ff6500;box-shadow:inset 3px 0 0 #ff6500,0 4px 12px rgba(25,38,50,.08)
}
body.dashboard-page[data-hso-theme="dorfic"] .customization-theme-choice strong{color:#202a34}
body.dashboard-page[data-hso-theme="dorfic"] .customization-theme-choice small{color:#66717c}
body.dashboard-page[data-hso-theme="dorfic"] .hso-select-menu{
 border:1px solid #bfc7ce;border-radius:5px;background:#fff;color:#202a34;box-shadow:0 10px 25px rgba(22,34,46,.14)
}
body.dashboard-page[data-hso-theme="dorfic"] .hso-select-option{color:#202a34}
body.dashboard-page[data-hso-theme="dorfic"] .hso-select-option[aria-selected="true"]{
 background:#fff1e7;color:#c94b0b;box-shadow:inset 3px 0 0 #ff6500
}
body.dashboard-page[data-hso-theme="dorfic"] .account-detail-card{border-left:3px solid #ff6500}
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-card{position:relative;overflow:hidden}
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-card:after{
 content:"";position:absolute;right:0;top:0;width:56px;height:4px;
 background:repeating-linear-gradient(135deg,#ff6500 0 7px,#e84a16 7px 10px);opacity:.95
}
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-card-kicker:after{
 content:"";display:inline-block;width:25px;height:3px;margin:0 0 3px 9px;
 background:linear-gradient(90deg,#ff6500 0 70%,#df2b27 70% 100%)
}
body.dashboard-page[data-hso-theme="dorfic"] a{color:#006aa8}
body.dashboard-page[data-hso-theme="dorfic"] button:focus-visible,
body.dashboard-page[data-hso-theme="dorfic"] a:focus-visible,
body.dashboard-page[data-hso-theme="dorfic"] input:focus-visible,
body.dashboard-page[data-hso-theme="dorfic"] select:focus-visible{outline:2px solid #ff6500;outline-offset:3px}
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-card:hover{
 transform:translateY(-2px);box-shadow:0 12px 24px rgba(28,40,52,.1)
}
body.dashboard-page[data-hso-theme="dorfic"] .dashboard-card::before{
 background:repeating-linear-gradient(135deg,transparent 0 8px,rgba(32,42,52,.018) 8px 9px)
}

/* Keep the Account Center shell fixed; long section content scrolls inside its pane. */
body.dashboard-page[data-hso-theme] .account-modal{
 height:min(820px,calc(100dvh - 56px))!important;
 max-height:min(820px,calc(100dvh - 56px))!important;
 min-height:0!important;box-sizing:border-box
}
body.dashboard-page[data-hso-theme] .account-modal-body{
 min-height:0;flex:1 1 auto;overflow:hidden
}
body.dashboard-page[data-hso-theme] .account-modal-content{
 min-width:0;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain
}
body.dashboard-page[data-hso-theme] .account-modal-sidebar{
 min-width:0;min-height:0;display:flex!important;flex-direction:column!important;
 align-items:stretch!important;justify-content:flex-start!important;row-gap:0!important;gap:0!important
}
body.dashboard-page[data-hso-theme] .account-modal-title{
 position:relative!important;top:auto!important;left:auto!important;
 margin:0 0 2px!important;padding:0!important
}
body.dashboard-page[data-hso-theme] .account-modal-nav{
 position:relative!important;display:flex!important;flex-direction:column!important;
 align-items:stretch!important;flex:0 0 auto!important;align-self:stretch!important;
 gap:8px!important;margin:0!important;padding:0!important;transform:translateY(5%)!important
}
body.dashboard-page[data-hso-theme] .account-tab{
 min-height:44px!important;margin:0!important;box-sizing:border-box!important
}
@media(max-width:720px){
 body.dashboard-page[data-hso-theme] .account-modal-nav{flex-direction:row!important;gap:8px!important}
 body.dashboard-page[data-hso-theme] .account-tab{min-height:72px!important}
}
@media(max-width:720px){
 body.dashboard-page[data-hso-theme] .account-modal{
  height:calc(100dvh - 20px)!important;max-height:calc(100dvh - 20px)!important
 }
 body.dashboard-page[data-hso-theme] .account-modal-body{
  grid-template-rows:auto minmax(0,1fr);min-height:0
 }
 body.dashboard-page[data-hso-theme] .account-modal-content{
  min-height:0;overflow-x:hidden;overflow-y:auto
 }
}
@media(max-height:560px){
 body.dashboard-page[data-hso-theme] .account-modal{
  height:calc(100dvh - 24px)!important;max-height:calc(100dvh - 24px)!important
 }
}

/* Frutiger Aero: no outer Jupiter panel border; account identity cards use bright gel-glass. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .jupiter-connection{
 border:0!important;border-radius:0!important;padding:0!important;background:transparent!important;
 box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important
}
/* Frutiger Aero: subdued blue gel for account identity cards, with controlled specular highlights. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-panel[data-account-panel="details"] .account-detail-card{
 border:1px solid rgba(196,239,250,.66)!important;border-radius:22px!important;
 background:radial-gradient(ellipse at 15% 0%,rgba(225,250,255,.46),transparent 55%),
 linear-gradient(145deg,rgba(105,185,208,.76),rgba(69,167,195,.72) 48%,rgba(37,129,173,.80))!important;
 color:#06486d;box-shadow:0 12px 28px rgba(0,61,105,.2),inset 1px 1px 2px rgba(255,255,255,.58),
 inset 0 -2px 6px rgba(0,97,141,.19)!important;
 backdrop-filter:blur(18px) saturate(165%)!important;-webkit-backdrop-filter:blur(18px) saturate(165%)!important
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-panel[data-account-panel="details"] .account-detail-card:before{
 border-radius:inherit;background:linear-gradient(115deg,rgba(255,255,255,.27),transparent 48%,rgba(81,205,233,.06))!important;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.58)
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-panel[data-account-panel="details"] .account-detail-title,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-panel[data-account-panel="details"] .account-detail-value{
 color:#06466b!important;text-shadow:0 1px 0 rgba(255,255,255,.5)!important
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-panel[data-account-panel="details"] .account-detail-note,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-panel[data-account-panel="details"] .account-feature-status{color:#236481!important}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-panel[data-account-panel="details"] .account-feature-status{
 border-color:rgba(37,143,178,.3);background:linear-gradient(180deg,rgba(224,250,255,.42),rgba(71,168,199,.28));
 box-shadow:inset 0 1px 0 rgba(255,255,255,.58),0 2px 6px rgba(0,76,118,.12)
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-panel[data-account-panel="details"] .account-detail-status{
 color:#286d3b;text-shadow:0 1px 0 rgba(255,255,255,.64)
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-panel[data-account-panel="details"] .account-detail-title img,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-panel[data-account-panel="details"] .account-detail-status img{filter:drop-shadow(0 2px 2px rgba(0,65,98,.25))}



/* Cross-device layout pass: preserve theme visuals while preventing cramped and overflowing layouts. */
body.dashboard-page{width:100%;min-width:0;min-height:100svh;overflow-x:clip}
body.dashboard-page .dashboard-shell{width:100%;max-width:100%;min-width:0;margin-inline:auto;padding-left:max(env(safe-area-inset-left),clamp(10px,2.2vw,28px));padding-right:max(env(safe-area-inset-right),clamp(10px,2.2vw,28px))}
body.dashboard-page .dashboard-main,body.dashboard-page .dashboard-widgets,body.dashboard-page .dashboard-card,body.dashboard-page .account-modal,body.dashboard-page .account-modal-body,body.dashboard-page .account-modal-sidebar,body.dashboard-page .account-modal-content,body.dashboard-page .account-panel{min-width:0;max-width:100%}
body.dashboard-page .dashboard-main{margin-inline:auto}
body.dashboard-page .dashboard-card{overflow-wrap:anywhere}
body.dashboard-page :is(img,svg,video,canvas){max-width:100%}
body.dashboard-page :is(input,select,textarea,button){max-width:100%}
body.dashboard-page .account-modal-content{overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
body.dashboard-page .account-overlay{padding:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left))}
@media(max-width:900px){
 body.dashboard-page .dashboard-main{width:100%;padding-inline:0}
 body.dashboard-page .dashboard-topbar{gap:12px;min-width:0}
 body.dashboard-page .dashboard-heading h1{max-width:100%;overflow-wrap:anywhere}
 body.dashboard-page .account-modal{width:min(860px,calc(100vw - 24px));max-height:calc(100dvh - 24px)}
 body.dashboard-page .account-modal-body{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);min-height:0}
 body.dashboard-page .account-modal-sidebar{min-width:0;max-width:100%}
 body.dashboard-page .account-modal-nav{display:flex;flex-direction:row;flex-wrap:nowrap;max-width:100%;overflow-x:auto;overflow-y:hidden;overscroll-behavior-inline:contain;scrollbar-width:none;-webkit-overflow-scrolling:touch}
 body.dashboard-page .account-modal-nav::-webkit-scrollbar{display:none}
 body.dashboard-page .account-modal-nav .account-tab{flex:0 0 auto;min-width:max-content}
}
@media(max-width:680px){
 body.dashboard-page .dashboard-shell{padding-top:max(10px,env(safe-area-inset-top));padding-bottom:max(12px,env(safe-area-inset-bottom))}
 body.dashboard-page .dashboard-topbar{width:100%;min-height:58px;height:auto;flex-basis:auto;gap:8px;padding-inline:10px}
 body.dashboard-page .dashboard-brand{min-width:0;max-width:calc(100% - 54px);gap:8px}
 body.dashboard-page .dashboard-brand-logo{width:auto;max-width:min(190px,calc(100vw - 142px));height:auto;max-height:24px;object-fit:contain}
 body.dashboard-page .dashboard-account,body.dashboard-page .dashboard-account-trigger{width:44px;height:44px;flex:0 0 44px}
 body.dashboard-page .dashboard-main{padding-top:clamp(18px,3.5vh,30px)}
 body.dashboard-page .dashboard-widgets{gap:12px}
 body.dashboard-page .dashboard-card{padding:clamp(13px,3.5vw,20px);border-radius:20px}
 body.dashboard-page .account-overlay{align-items:stretch;overflow-y:auto;place-items:stretch}
 body.dashboard-page .account-modal{width:100%;height:100%;max-height:100%;min-height:0;margin:auto 0;padding:clamp(12px,3vw,18px);border-radius:20px;display:flex;flex-direction:column}
 body.dashboard-page .account-modal-body{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);flex:1 1 auto;min-height:0;overflow:hidden}
 body.dashboard-page .account-modal-sidebar{min-width:0;padding:12px 4px 10px}
 body.dashboard-page .account-modal-nav{gap:6px!important;padding:0 0 3px!important;transform:none!important}
 body.dashboard-page .account-modal-nav .account-tab{min-height:46px!important;height:auto;min-width:max-content;padding:8px 12px!important;font-size:12px}
 body.dashboard-page .account-modal-content{min-height:0;overflow-x:hidden;overflow-y:auto;padding:10px 2px 4px;-webkit-overflow-scrolling:touch}
 body.dashboard-page .account-panel{width:100%;min-width:0}
 body.dashboard-page .customization-controls,body.dashboard-page .customization-theme-grid{grid-template-columns:minmax(0,1fr)}
 body.dashboard-page .customization-theme-choice{grid-template-columns:76px minmax(0,1fr)}
 body.dashboard-page :is(input,select,textarea){font-size:16px}
}
@media(max-width:480px){
 body.dashboard-page .dashboard-topbar{min-height:54px;padding-inline:8px}
 body.dashboard-page .dashboard-brand-logo{max-width:calc(100vw - 132px);max-height:22px}
 body.dashboard-page .dashboard-heading h1{font-size:clamp(28px,8vw,40px);line-height:1.08}
 body.dashboard-page .dashboard-card-title{font-size:clamp(17px,5vw,21px)}
 body.dashboard-page .account-modal-title{max-width:calc(100% - 50px);font-size:18px}
 body.dashboard-page .account-modal-close{top:10px;right:10px}
 body.dashboard-page .account-modal-nav .account-tab{padding-inline:10px!important;font-size:11px}
 body.dashboard-page .account-detail-card,body.dashboard-page .jupiter-connection,body.dashboard-page .customization-group{min-width:0;max-width:100%}
 body.dashboard-page .account-footer-button,body.dashboard-page .grades-button,body.dashboard-page .customization-reset{max-width:100%;white-space:normal}
}
@media(max-width:360px){
 body.dashboard-page .dashboard-shell{padding-inline:max(8px,env(safe-area-inset-left)) max(8px,env(safe-area-inset-right))}
 body.dashboard-page .dashboard-brand-logo{max-width:calc(100vw - 118px)}
 body.dashboard-page .account-modal-nav .account-tab{padding-inline:8px!important;font-size:10px}
 body.dashboard-page .account-modal-sidebar{padding-inline:0}
}
@media(max-height:560px) and (orientation:landscape){
 body.dashboard-page .account-overlay{padding:6px}
 body.dashboard-page .account-modal{height:calc(100dvh - 12px);max-height:calc(100dvh - 12px);overflow:hidden}
 body.dashboard-page .account-modal-body{min-height:0}
 body.dashboard-page .account-modal-content{min-height:0;overflow-y:auto}
}
@media(prefers-reduced-motion:reduce){
 body.dashboard-page .account-modal-content{scroll-behavior:auto}
}

/* Frutiger Aero close control: keep the glyph clean without a pill outline. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:hover {
  border: 0 !important;
  box-shadow: none !important;
}

/* Mobile navigation is a pair of real controls: wordmark/home and Discord profile. */
@media(max-width:680px) {
  body.dashboard-page .dashboard-app-icon { display:none !important; }
  body.dashboard-page .dashboard-topbar {
    display:flex;align-items:center;justify-content:space-between;gap:10px;
    width:100%;min-height:54px;height:auto;padding:0!important;
    border:0!important;border-radius:0!important;background:transparent!important;
    box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;
  }
  body.dashboard-page .dashboard-brand {
    display:flex;align-items:center;justify-content:flex-start;flex:1 1 auto;
    min-width:0;max-width:calc(100% - 50px);min-height:42px;gap:0;
    padding:7px 12px;border:1px solid var(--hso-theme-border);
    border-radius:16px;background:var(--hso-theme-surface);
    box-shadow:var(--hso-theme-shadow);color:var(--hso-theme-text);
    text-decoration:none;overflow:hidden;
    -webkit-backdrop-filter:var(--hso-theme-glass);backdrop-filter:var(--hso-theme-glass);
  }
  body.dashboard-page .dashboard-brand-logo {
    display:block;width:auto;max-width:100%;height:auto;max-height:23px;
    margin:0;object-fit:contain;object-position:left center;
  }
  body.dashboard-page .dashboard-account,
  body.dashboard-page .dashboard-account-trigger {
    width:40px;height:40px;flex:0 0 40px;
  }
  body.dashboard-page .dashboard-account-trigger { overflow:visible!important; }
  body.dashboard-page .account-modal-nav {
    display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;
    align-items:stretch;gap:6px!important;width:100%;max-width:100%;
    padding:0!important;margin:0;overflow:visible!important;
    overscroll-behavior:unset!important;scrollbar-width:none;
  }
  body.dashboard-page .account-modal-nav::-webkit-scrollbar { display:none!important; }
  body.dashboard-page .account-modal-nav .account-tab {
    display:flex!important;flex:1 1 0!important;flex-direction:column;
    align-items:center;justify-content:center;gap:3px;
    min-width:0!important;max-width:100%;min-height:54px!important;height:auto;
    padding:6px 3px!important;white-space:normal;text-align:center;
  }
  body.dashboard-page .account-modal-nav .account-tab img {
    display:block;width:15px;height:15px;flex:0 0 15px;object-fit:contain;
  }
  body.dashboard-page .account-modal-nav .account-tab span {
    display:block;width:100%;min-width:0;max-width:100%;
    font-size:10px;line-height:1.15;text-align:center;
    white-space:normal;overflow-wrap:anywhere;hyphens:auto;
  }
  body.dashboard-page .account-modal-close {
    border:0!important;box-shadow:none!important;
  }
}
@media(max-width:480px) {
  body.dashboard-page .dashboard-brand { min-height:40px;padding:6px 10px;border-radius:14px; }
  body.dashboard-page .dashboard-brand-logo { max-height:21px; }
  body.dashboard-page .account-modal-nav { gap:4px!important; }
  body.dashboard-page .account-modal-nav .account-tab { min-height:52px!important;padding:5px 2px!important; }
  body.dashboard-page .account-modal-nav .account-tab span { font-size:9.5px; }
  body.dashboard-page .account-modal-nav .account-tab img { width:14px;height:14px;flex-basis:14px; }
}
@media(max-width:360px) {
  body.dashboard-page .dashboard-account,
  body.dashboard-page .dashboard-account-trigger { width:36px;height:36px;flex-basis:36px; }
  body.dashboard-page .dashboard-brand { max-width:calc(100% - 44px);padding-inline:8px; }
  body.dashboard-page .dashboard-brand-logo { max-height:19px; }
  body.dashboard-page .account-modal-nav .account-tab span { font-size:9px;letter-spacing:-.02em; }
}

/* Mobile nav is a true bottom dock, with the HSoCrack wordmark in the left-side app slot. */
@media(max-width:680px){
 body.dashboard-page .dashboard-shell{
  padding-top:max(10px,env(safe-area-inset-top))!important;
  padding-bottom:calc(104px + env(safe-area-inset-bottom))!important
 }
 body.dashboard-page #dashboard-topbar.dashboard-topbar{
  position:fixed!important;top:auto!important;
  left:max(10px,env(safe-area-inset-left))!important;
  right:max(10px,env(safe-area-inset-right))!important;
  bottom:calc(10px + env(safe-area-inset-bottom))!important;
  z-index:90!important;width:auto!important;min-width:0!important;
  height:64px!important;min-height:64px!important;max-height:64px!important;
  display:flex!important;align-items:center!important;justify-content:space-between!important;
  gap:8px!important;margin:0!important;padding:8px 10px!important;
  border:1px solid var(--hso-theme-border,rgba(218,238,255,.28))!important;
  border-radius:22px!important;
  background:rgba(11,24,43,.78)!important;
  box-shadow:0 12px 34px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.25)!important;
  -webkit-backdrop-filter:blur(28px) saturate(185%)!important;
  backdrop-filter:blur(28px) saturate(185%)!important
 }
 body.dashboard-page #dashboard-app-icon.dashboard-app-icon{display:none!important}
 body.dashboard-page .dashboard-brand{
  display:flex!important;align-items:center!important;justify-content:flex-start!important;
  flex:1 1 auto!important;min-width:0!important;width:auto!important;
  max-width:calc(100% - 54px)!important;min-height:42px!important;
  margin-left:0!important;padding:6px 10px!important;gap:0!important;
  border:0!important;outline:0!important;background:transparent!important;box-shadow:none!important
 }
 body.dashboard-page .dashboard-brand:hover,
 body.dashboard-page .dashboard-brand:focus,
 body.dashboard-page .dashboard-brand:focus-visible{
  border:0!important;outline:0!important;background:transparent!important;box-shadow:none!important
 }
 body.dashboard-page .dashboard-brand::before,
 body.dashboard-page .dashboard-brand::after{display:none!important;content:none!important}
 body.dashboard-page .dashboard-brand-logo{
  display:block!important;width:auto!important;max-width:100%!important;
  max-height:19.8px!important;margin:0!important;object-fit:contain!important;
  object-position:left center!important
 }
 body.dashboard-page .dashboard-account,
 body.dashboard-page .dashboard-account-trigger{
  width:41px!important;height:41px!important;flex:0 0 41px!important
 }
 body.dashboard-page .dashboard-account-trigger{overflow:visible!important}
 body.dashboard-page .dashboard-account-details.hso-account-popover{
  z-index:120!important;max-height:calc(100dvh - 112px - env(safe-area-inset-bottom))!important
 }
 body.account-overlay-open #dashboard-topbar{z-index:40!important}
 body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:hover,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:active,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:focus{
  border:0!important;border-width:0!important;border-color:transparent!important;
  outline-offset:3px;box-shadow:none!important;background:transparent!important
 }
 body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close::before,
 body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close::after{display:none!important;content:none!important}
 body.dashboard-page .account-modal-nav{
  display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;
  align-items:stretch!important;width:100%!important;max-width:100%!important;
  min-width:0!important;gap:5px!important;margin:0!important;padding:0!important;
  overflow:visible!important;overscroll-behavior:unset!important
 }
 body.dashboard-page .account-modal-nav .account-tab{
  display:flex!important;flex:1 1 0!important;flex-direction:column!important;
  align-items:center!important;justify-content:center!important;gap:3px!important;
  width:100%!important;min-width:0!important;max-width:100%!important;
  min-height:52px!important;height:auto!important;padding:5px 2px!important;
  white-space:normal!important;text-align:center!important
 }
 body.dashboard-page .account-modal-nav .account-tab img{
  display:block!important;width:14px!important;height:14px!important;flex:0 0 14px!important
 }
 body.dashboard-page .account-modal-nav .account-tab span{
  display:block!important;width:100%!important;min-width:0!important;max-width:100%!important;
  font-size:9.5px!important;line-height:1.12!important;text-align:center!important;
  white-space:normal!important;overflow-wrap:anywhere!important
 }
}
@media(max-width:420px){
 body.dashboard-page .dashboard-account,
 body.dashboard-page .dashboard-account-trigger{width:38px!important;height:38px!important;flex-basis:38px!important}
}
@media(max-width:360px){
 body.dashboard-page .dashboard-account,
 body.dashboard-page .dashboard-account-trigger{width:38px!important;height:38px!important;flex-basis:38px!important}
 body.dashboard-page #dashboard-topbar.dashboard-topbar{left:8px!important;right:8px!important}
 body.dashboard-page .dashboard-brand{margin-left:0!important;padding-inline:7px!important}
 body.dashboard-page .dashboard-brand-logo{max-height:17.1px!important}
 body.dashboard-page .account-modal-nav{gap:3px!important}
 body.dashboard-page .account-modal-nav .account-tab span{font-size:8.8px!important}
}
body.dashboard-page [hidden],
body.dashboard-page .hso-security-confirm-overlay[hidden]{display:none!important}

/* The Frutiger close glyph has no button outline, including every interaction state. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:hover,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:active,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:focus,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:focus-visible{
 border:0!important;border-width:0!important;border-color:transparent!important;
 outline-offset:3px;box-shadow:none!important;background:transparent!important
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close::before,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close::after{
 display:none!important;content:none!important
}

/* Keep Discord's transparent frame artwork intact in every theme. */
body.dashboard-page .discord-avatar-stack > .discord-avatar-decoration{
 position:absolute!important;inset:-17%!important;z-index:2!important;
 width:134%!important;height:134%!important;max-width:none!important;
 display:block!important;overflow:visible!important;object-fit:contain!important;
 border:0!important;border-radius:0!important;box-shadow:none!important;
 transform:none!important;pointer-events:none!important
}

/* Password confirmation modal: theme-aware glass surface, with a separate factor choice. */
.hso-security-confirm-overlay{
 position:fixed;inset:0;z-index:1200;display:grid;place-items:center;
 padding:max(14px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right))
 max(14px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));
 opacity:0;visibility:hidden;pointer-events:none;transition:opacity .18s ease,visibility .18s ease
}
.hso-security-confirm-overlay.is-open{opacity:1;visibility:visible;pointer-events:auto}
.hso-security-confirm-overlay[hidden]{display:none!important}
.hso-security-confirm-backdrop{
 position:absolute;inset:0;width:100%;height:100%;padding:0;border:0!important;
 border-radius:0!important;background:rgba(2,9,20,.62)!important;
 -webkit-backdrop-filter:blur(16px) saturate(130%);backdrop-filter:blur(16px) saturate(130%);
 cursor:pointer
}
.hso-security-confirm-modal{
 position:relative;z-index:1;width:min(440px,100%);max-height:calc(100dvh - 28px);
 overflow:auto;padding:27px;border:1px solid var(--hso-theme-border,rgba(226,242,255,.28));
 border-radius:25px;color:var(--hso-theme-text,#f5f9ff);
 background:var(--hso-theme-surface,linear-gradient(145deg,rgba(235,248,255,.2),rgba(10,25,44,.92)));
 -webkit-backdrop-filter:blur(32px) saturate(180%);backdrop-filter:blur(32px) saturate(180%);
 box-shadow:0 28px 80px rgba(0,0,0,.42),inset 1px 1px 1px rgba(255,255,255,.34);
 transform:translateY(10px) scale(.985);transition:transform .24s cubic-bezier(.2,.8,.2,1)
}
.hso-security-confirm-overlay.is-open .hso-security-confirm-modal{transform:translateY(0) scale(1)}
.hso-security-confirm-modal h3{margin:0 38px 8px 0;font-size:22px;letter-spacing:-.035em}
.hso-security-confirm-modal>p{margin:0 0 18px;color:var(--hso-theme-muted,rgba(232,242,255,.72));font-size:13px;line-height:1.55}
.hso-security-confirm-close{
 position:absolute;top:11px;right:12px;width:34px;height:34px;min-height:34px;
 display:grid;place-items:center;padding:0;border:0!important;border-radius:10px;
 background:transparent!important;color:inherit;font-size:25px;line-height:1;cursor:pointer;
 box-shadow:none!important
}
.hso-security-confirm-factor{display:grid;gap:9px;margin:10px 0}
.hso-security-confirm-factor label{font-size:12px;font-weight:700}
.hso-security-confirm-factor input{
 width:100%;height:46px;padding:0 14px;border:1px solid var(--hso-theme-border,rgba(255,255,255,.25));
 border-radius:13px;background:rgba(4,13,25,.3);color:inherit;font:600 18px ui-monospace,monospace;
 letter-spacing:.18em;text-align:center
}
.hso-security-confirm-modal>button.grades-button{width:100%;margin-top:9px}
.hso-security-confirm-status{min-height:18px!important;margin:12px 0 0!important;color:var(--hso-theme-muted,rgba(232,242,255,.72));font-size:12px!important;line-height:1.45}
@media(prefers-reduced-motion:reduce){
 .hso-security-confirm-overlay,.hso-security-confirm-modal{transition:none!important}
}

/* Enrollment actions sit slightly below their explanatory text. */
body.dashboard-page #hso-passkey-add,
body.dashboard-page #hso-totp-start{margin-top:3%!important}
/* Frutiger Aero keeps the shared X artwork but removes its pill border only. */
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:hover,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:active,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:focus,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close:focus-visible{
 border:0!important;border-width:0!important;border-color:transparent!important;
 background:transparent!important;box-shadow:none!important;text-shadow:none!important;transform:none!important
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close::before,
body.dashboard-page[data-hso-theme="frutiger-aero"] .account-modal-close::after{
 display:none!important;content:none!important;border:0!important;box-shadow:none!important
}
/* The profile menu is portaled to body, so it needs a layer above the mobile dock. */
@media(max-width:680px){
 body.dashboard-page .dashboard-account-details.hso-account-popover{
  z-index:120!important;max-height:calc(100dvh - 112px - env(safe-area-inset-bottom))!important
 }
 body.dashboard-page .dashboard-account-details.hso-account-popover.is-open{
  pointer-events:auto!important;visibility:visible!important;opacity:1!important
 }
}
/* Custom 1–8 stop page background palette, independent of wallpaper selection. */
.customization-background-colors{
 grid-column:1/-1;display:grid;gap:12px;min-width:0;margin:2px 0 4px;padding:15px;
 border:1px solid var(--hso-theme-border,rgba(231,242,255,.18));border-radius:16px;
 background:color-mix(in srgb,var(--hso-theme-surface,rgba(255,255,255,.06)) 78%,transparent)
}
.customization-background-colors-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
.customization-background-colors-heading h5{margin:0;color:var(--hso-theme-text,#f8fbff);font-size:12px;font-weight:750}
.customization-background-colors-heading p{margin:5px 0 0;color:var(--hso-theme-muted,rgba(226,237,251,.66));font-size:10px;line-height:1.45}
.customization-background-colors-count{flex:0 0 auto;padding:5px 8px;border:1px solid var(--hso-theme-border,rgba(255,255,255,.18));border-radius:999px;color:var(--hso-theme-muted,#d2def0);font-size:10px;font-variant-numeric:tabular-nums}
.customization-background-colors-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:9px;min-width:0}
.customization-background-color-item{display:grid;grid-template-columns:minmax(0,1fr) 42px;align-items:center;gap:8px;min-width:0;padding:8px;border:1px solid var(--hso-theme-border,rgba(255,255,255,.14));border-radius:12px;background:var(--hso-theme-control-bg,rgba(255,255,255,.04))}
.customization-background-color-label{grid-column:1/-1;color:var(--hso-theme-muted,#cbd7e8);font-size:10px;font-weight:700}
.customization-background-color-input{appearance:none;-webkit-appearance:none;width:100%;height:36px;min-width:0;padding:3px;border:1px solid var(--hso-theme-border,rgba(255,255,255,.22));border-radius:10px;background:transparent;cursor:pointer;overflow:hidden}
.customization-background-color-input::-webkit-color-swatch-wrapper{padding:0}
.customization-background-color-input::-webkit-color-swatch{border:0;border-radius:7px}
.customization-background-color-input::-moz-color-swatch{border:0;border-radius:7px}
.customization-background-color-input:focus-visible{outline:2px solid var(--hso-theme-accent-strong,#c5ddff);outline-offset:3px}
.customization-background-color-remove{min-height:34px;padding:0 7px;border:1px solid var(--hso-theme-border,rgba(255,255,255,.18));border-radius:9px;background:transparent;color:var(--hso-theme-muted,#d2def0);font-size:10px;cursor:pointer}
.customization-background-color-remove:hover{border-color:var(--hso-theme-accent,#9eb9df);color:var(--hso-theme-text,#fff)}
.customization-background-add{justify-self:start;min-height:36px;padding:0 12px;border:1px solid var(--hso-theme-border,rgba(255,255,255,.22));border-radius:11px;background:var(--hso-theme-control-bg,rgba(255,255,255,.07));color:var(--hso-theme-control-text,#f4f7fc);font-size:11px;font-weight:700;cursor:pointer}
.customization-background-add:hover{border-color:var(--hso-theme-accent,#9eb9df);transform:translateY(-1px)}
.customization-background-add:disabled{opacity:.5;cursor:not-allowed;transform:none}
body.dashboard-page[data-hso-theme="frutiger-aero"] .customization-background-colors{
 border-color:rgba(222,250,255,.56);background:linear-gradient(145deg,rgba(211,250,255,.25),rgba(7,92,143,.27));
 box-shadow:inset 1px 1px 1px rgba(255,255,255,.55),0 10px 28px rgba(0,47,88,.16)
}
body.dashboard-page[data-hso-theme="frutiger-aero"] .customization-background-color-item{
 border-color:rgba(226,252,255,.4);background:rgba(1,75,128,.24)
}
@media(max-width:420px){.customization-background-colors-list{grid-template-columns:repeat(2,minmax(0,1fr))}}



/* Compact background palette paired with the Background selector. */
.customization-background-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(190px,.82fr);align-items:start;gap:12px;min-width:0}
.customization-background-row>.customization-field{min-width:0}
.customization-background-colors{min-width:0;display:grid;gap:9px;padding:11px;border:1px solid var(--hso-theme-border,rgba(231,242,255,.18));border-radius:var(--hso-theme-control-radius,14px);background:var(--hso-theme-control-bg,rgba(255,255,255,.055))}
.customization-background-colors-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}
.customization-background-colors-heading h5{margin:0;font-size:12px;font-weight:700}
.customization-background-colors-list{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.customization-background-color-item{position:relative;display:grid;justify-items:center;gap:3px}
.customization-background-color-label{display:none}
.customization-background-color-input{width:31px!important;height:31px!important;padding:2px!important;border:1px solid var(--hso-theme-border,rgba(255,255,255,.3))!important;border-radius:50%!important;background:transparent!important;overflow:hidden;cursor:pointer}
.customization-background-color-input::-webkit-color-swatch-wrapper{padding:0}
.customization-background-color-input::-webkit-color-swatch{border:0;border-radius:50%}
.customization-background-color-remove{position:absolute;top:-6px;right:-7px;width:16px;height:16px;padding:0;border:0;border-radius:50%;background:var(--hso-theme-elevated,#26364d);color:var(--hso-theme-text,#fff);font-size:10px;line-height:16px;cursor:pointer}
.customization-background-palette-actions{display:flex;gap:7px;flex-wrap:wrap}
.customization-background-add,.customization-background-pick{min-height:30px;padding:0 10px;border:1px solid var(--hso-theme-border,rgba(255,255,255,.18));border-radius:var(--hso-theme-control-radius,9px);background:var(--hso-theme-elevated,rgba(255,255,255,.07));color:var(--hso-theme-text,#fff);font:inherit;font-size:11px;cursor:pointer}
.customization-background-add:disabled{opacity:.45;cursor:not-allowed}
@media(max-width:720px){.customization-background-row{grid-template-columns:minmax(0,1fr)}}
body[data-hso-theme="frutiger-aero"] .customization-background-colors{border-color:rgba(196,244,255,.58);background:linear-gradient(145deg,rgba(224,251,255,.28),rgba(27,135,192,.2) 45%,rgba(4,57,98,.72));box-shadow:inset 1px 1px 2px rgba(255,255,255,.55),0 8px 18px rgba(0,72,119,.18)}
body[data-hso-theme="material-3"],body[data-hso-theme="material-3-glass"]{--hso-m3-symbol-fallback:1}

.hso-audio-setting-row input[type="range"]{width:min(48%,240px);min-width:120px;accent-color:var(--hso-theme-accent,#9fc4ff);cursor:pointer}
.hso-audio-setting-row output{color:var(--hso-theme-muted,#b8c2d2);font-size:11px;font-variant-numeric:tabular-nums}
body[data-hso-theme="frutiger-aero"] .hso-audio-setting-row input[type="range"]{accent-color:#75dcff}

/* Background selector: the live preview meets the menu's top and side edges. */
body.dashboard-page[data-hso-theme] .hso-select-menu--background{gap:12px;padding:0 14px 14px}
body.dashboard-page[data-hso-theme] .hso-select-menu--background .hso-select-preview-stage{width:calc(100% + 28px);height:152px;min-height:152px;margin:0 -14px;border:0;border-radius:var(--hso-theme-radius) var(--hso-theme-radius) 12px 12px}
body.dashboard-page[data-hso-theme] .hso-select-menu--background .hso-select-options{scrollbar-width:none;-ms-overflow-style:none}
body.dashboard-page[data-hso-theme] .hso-select-menu--background .hso-select-options::-webkit-scrollbar{display:none;width:0;height:0}

/* Keep the two-pane Account Center intact on tablet-sized desktop viewports.
   Only compact phones switch to the stacked navigation/content layout. */
@media(min-width:681px) and (max-width:900px){
 body.dashboard-page[data-hso-theme] .account-modal-body{display:grid!important;grid-template-columns:minmax(168px,.95fr) minmax(0,3.05fr)!important;grid-template-rows:minmax(0,1fr)!important;grid-auto-flow:row!important;min-height:0!important;overflow:hidden!important}
 body.dashboard-page[data-hso-theme] .account-modal-sidebar{grid-column:1!important;grid-row:1!important;min-width:0!important;min-height:0!important;padding:20px 12px 16px!important;border-right:1px solid rgba(237,246,255,.18)!important;border-bottom:0!important}
 body.dashboard-page[data-hso-theme] .account-modal-nav{display:flex!important;flex-direction:column!important;flex-wrap:nowrap!important;align-items:stretch!important;gap:8px!important;width:100%!important;max-width:100%!important;min-width:0!important;overflow:visible!important;margin:0!important;padding:0!important;transform:none!important}
 body.dashboard-page[data-hso-theme] .account-modal-nav .account-tab{flex:0 0 auto!important;width:100%!important;min-width:0!important;min-height:44px!important;padding-inline:10px!important}
 body.dashboard-page[data-hso-theme] .account-modal-content{display:block!important;grid-column:2!important;grid-row:1!important;min-width:0!important;min-height:0!important;overflow-x:hidden!important;overflow-y:auto!important;overscroll-behavior:contain;align-self:stretch!important;padding:20px 20px 24px!important}
}

/* Account Center viewport containment.
   Give the modal body a definite flex allocation, then constrain its grid tracks.
   This prevents tab panels from being laid out after the visible modal instead
   of inside the content viewport. */
body.dashboard-page[data-hso-theme] .account-modal{
  display:flex!important;
  flex-direction:column!important;
  min-height:0!important;
  overflow:hidden!important;
}
body.dashboard-page[data-hso-theme] .account-modal-body{
  display:grid!important;
  flex:1 1 0%!important;
  height:0!important;
  min-height:0!important;
  max-height:100%!important;
  grid-template-columns:minmax(168px,1fr) minmax(0,4fr)!important;
  grid-template-rows:minmax(0,1fr)!important;
  grid-auto-rows:minmax(0,1fr)!important;
  align-items:stretch!important;
  overflow:hidden!important;
  padding-top:0!important;
}
body.dashboard-page[data-hso-theme] .account-modal-sidebar{
  grid-column:1!important;
  grid-row:1!important;
  min-height:0!important;
  max-height:100%!important;
  overflow-x:hidden!important;
  overflow-y:auto!important;
}
body.dashboard-page[data-hso-theme] .account-modal-content{
  display:block!important;
  grid-column:2!important;
  grid-row:1!important;
  width:100%!important;
  height:100%!important;
  min-width:0!important;
  min-height:0!important;
  max-height:100%!important;
  align-self:stretch!important;
  justify-self:stretch!important;
  overflow-x:hidden!important;
  overflow-y:auto!important;
  overscroll-behavior:contain!important;
  contain:layout paint;
}
body.dashboard-page[data-hso-theme] .account-panel{
  position:relative!important;
  width:100%!important;
  min-width:0!important;
  max-width:100%!important;
  margin:0!important;
}
body.dashboard-page[data-hso-theme] .account-panel[hidden]{
  display:none!important;
}
@media(max-width:680px){
  body.dashboard-page[data-hso-theme] .account-modal-body{
    grid-template-columns:minmax(0,1fr)!important;
    grid-template-rows:auto minmax(0,1fr)!important;
    grid-auto-rows:auto!important;
  }
  body.dashboard-page[data-hso-theme] .account-modal-sidebar{
    grid-column:1!important;
    grid-row:1!important;
    max-height:none!important;
    overflow:visible!important;
  }
  body.dashboard-page[data-hso-theme] .account-modal-content{
    grid-column:1!important;
    grid-row:2!important;
    height:100%!important;
    max-height:100%!important;
    padding-top:10px!important;
  }
}

`;
