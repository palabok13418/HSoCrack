import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizeText } from '../utils.js';

const STATIC_ROOT = fileURLToPath(new URL('../../activity/dist/', import.meta.url));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon',
};
const REDIRECTS = new Set([301,302,303,307,308]);
const allowedArtworkHost = (host) => (
  host === 'i.ytimg.com' || host === 'img.youtube.com' || host === 'i.scdn.co'
  || host.endsWith('.mzstatic.com') || host === 'cdn-images.dzcdn.net'
  || host.endsWith('.dzcdn.net') || host.endsWith('.tidal.com')
);

function json(response, status, value) {
  response.writeHead(status, { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', 'x-content-type-options':'nosniff' });
  response.end(JSON.stringify(value));
}
async function readJson(request, limit = 8192) {
  const chunks = []; let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) throw new Error('Request body is too large.');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}
function safeArtworkUrl(value) {
  try {
    const url = new URL(String(value || ''));
    return url.protocol === 'https:' && allowedArtworkHost(url.hostname.toLowerCase()) ? url : null;
  } catch { return null; }
}
function durationMs(track) {
  const value = Number(track?.durationMs ?? track?.duration ?? 0);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return value > 100000 ? Math.round(value) : Math.round(value * 1000);
}

export class ActivityServer {
  constructor({ config, store, lyrics }) {
    this.config = config;
    this.store = store;
    this.lyrics = lyrics;
    this.authCache = new Map();
    this.lyricsCache = { key:'', status:'idle', lines:[], source:'' };
    this.server = createServer((request,response) => {
      void this.handle(request,response).catch((error) => {
        console.warn('[activity] Request failed: ' + sanitizeText(error?.message || error,180));
        if (!response.headersSent) json(response,500,{error:'The Activity request could not be completed.'});
        else response.destroy();
      });
    });
  }
  listen() {
    return new Promise((resolveListen,reject) => {
      this.server.once('error',reject);
      this.server.listen(this.config.activityPort || 3000,'0.0.0.0',() => {
        this.server.removeListener('error',reject);
        console.info('[activity] Web server listening on port ' + (this.config.activityPort || 3000) + '.');
        resolveListen();
      });
    });
  }
  async exchangeCode(code) {
    if (!this.config.discordClientSecret) throw Object.assign(new Error('Set DISCORD_CLIENT_SECRET on the host to enable Activity sign-in.'),{status:503});
    const response = await fetch('https://discord.com/api/oauth2/token',{
      method:'POST',
      headers:{'content-type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({
        client_id:this.config.clientId,
        client_secret:this.config.discordClientSecret,
        grant_type:'authorization_code',
        code,
      }),
      signal:AbortSignal.timeout(10000),
    });
    const payload = await response.json().catch(()=>({}));
    if (!response.ok || !payload.access_token) throw Object.assign(new Error('Discord rejected the Activity authorization code.'),{status:401});
    return payload.access_token;
  }
  async authenticatedUser(request) {
    const match = /^Bearer\s+(.+)$/i.exec(String(request.headers.authorization || ''));
    if (!match) throw Object.assign(new Error('Activity sign-in is required.'),{status:401});
    const token = match[1].trim();
    const key = createHash('sha256').update(token).digest('hex');
    const cached = this.authCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.user;
    const response = await fetch('https://discord.com/api/v10/users/@me',{
      headers:{authorization:'Bearer '+token}, signal:AbortSignal.timeout(8000),
    });
    const user = await response.json().catch(()=>({}));
    if (!response.ok || !user.id) throw Object.assign(new Error('Your Discord Activity session expired. Reopen the Activity.'),{status:401});
    const guildResponse = await fetch('https://discord.com/api/v10/users/@me/guilds?limit=200',{
      headers:{authorization:'Bearer '+token}, signal:AbortSignal.timeout(8000),
    });
    const guilds = await guildResponse.json().catch(()=>null);
    if (!guildResponse.ok || !Array.isArray(guilds)) {
      throw Object.assign(new Error('Discord could not verify your server membership. Reopen the Activity.'),{status:403});
    }
    if (!guilds.some((guild)=>guild.id===this.config.guildId())) {
      throw Object.assign(new Error('You must be a member of the configured HSoCrack server to use this Activity.'),{status:403});
    }
    const safeUser = {id:user.id,username:sanitizeText(user.username || '',80)};
    this.authCache.set(key,{user:safeUser,expiresAt:Date.now()+240000});
    if (this.authCache.size > 500) for (const [hash,value] of this.authCache) if (value.expiresAt <= Date.now()) this.authCache.delete(hash);
    return safeUser;
  }
  requireConfiguredGuild(url) {
    if (url.searchParams.get('guild_id') !== this.config.guildId()) {
      throw Object.assign(new Error('Open this Activity from a channel in the configured HSoCrack server.'),{status:403});
    }
  }
  beginLyricsLookup(track,key) {
    if (this.lyricsCache.key === key) return;
    this.lyricsCache = {key,status:'loading',lines:[],source:''};
    this.lyrics.lookup(track).then((result) => {
      if (this.lyricsCache.key !== key) return;
      this.lyricsCache = {
        key,status:'ready',lines:Array.isArray(result.lines)?result.lines:[],
        source:sanitizeText(result.source || '',80),
        attributionUrl:result.attributionUrl === 'https://lrc.red' ? 'https://lrc.red' : '',
        attributionLabel:sanitizeText(result.attributionLabel || 'lrc.red',80),
      };
      console.info('[activity] Synchronized lyrics loaded for the current track.');
    }).catch((error) => {
      if (this.lyricsCache.key !== key) return;
      this.lyricsCache = {key,status:'error',lines:[],source:'',attributionUrl:'',attributionLabel:''};
      console.warn('[activity] No synchronized lyrics: '+sanitizeText(error?.message || error,180));
    });
  }
  async activityState() {
    const current = this.store.state.current;
    if (!current) {
      this.lyricsCache = {key:'',status:'idle',lines:[],source:'',attributionUrl:'',attributionLabel:''};
      return {playing:false,paused:false,positionMs:0,track:null,lyrics:{status:'idle',lines:[]}};
    }
    const identity = String(current.id || current.videoId || current.title+'|'+(current.artist || ''));
    this.beginLyricsLookup(current,identity);
    const startedAt = Number(this.store.state.currentStartedAt) || 0;
    const pausedAt = Number(this.store.state.currentPausedAt) || 0;
    const lyrics = this.lyricsCache;
    return {
      playing:true,paused:Boolean(pausedAt),
      positionMs:startedAt ? Math.max(0,(pausedAt || Date.now())-startedAt) : 0,
      track:{
        identity,title:sanitizeText(current.title || 'Unknown track',200),
        artist:sanitizeText(current.artist || '',160),durationMs:durationMs(current),
        artwork:String(current.artwork || current.thumbnailUrl || current.thumbnail || ''),
      },
      lyrics:{status:lyrics.status,lines:lyrics.lines,source:lyrics.source,attributionUrl:lyrics.attributionUrl,attributionLabel:lyrics.attributionLabel},
    };
  }
  async artwork(value) {
    let target = safeArtworkUrl(value);
    if (!target) throw Object.assign(new Error('Artwork host is not allowed.'),{status:400});
    let upstream;
    for (let count=0;count<=3;count++) {
      upstream = await fetch(target,{redirect:'manual',headers:{accept:'image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8'},signal:AbortSignal.timeout(8000)});
      if (!REDIRECTS.has(upstream.status)) break;
      const location = upstream.headers.get('location');
      if (!location || count===3) throw Object.assign(new Error('Artwork redirect limit exceeded.'),{status:502});
      target = safeArtworkUrl(new URL(location,target).toString());
      if (!target) throw Object.assign(new Error('Artwork redirected to an untrusted host.'),{status:400});
    }
    const type = String(upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!upstream.ok || !type.startsWith('image/') || type==='image/svg+xml') throw Object.assign(new Error('Artwork could not be loaded.'),{status:502});
    const bytes = Buffer.from(await upstream.arrayBuffer());
    if (bytes.length > 5*1024*1024) throw Object.assign(new Error('Artwork exceeded the 5 MB limit.'),{status:413});
    return {bytes,contentType:type};
  }
  async serveStatic(pathname,response) {
    const relative = pathname==='/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
    const target = resolve(STATIC_ROOT,relative);
    if (target!==STATIC_ROOT && !target.startsWith(STATIC_ROOT+sep)) return response.writeHead(403).end('Forbidden');
    try {
      const bytes = await readFile(target);
      response.writeHead(200,{
        'content-type':MIME[extname(target).toLowerCase()] || 'application/octet-stream',
        'cache-control':target.endsWith('index.html')?'no-cache':'public, max-age=31536000, immutable',
        'x-content-type-options':'nosniff',
      });
      response.end(bytes);
    } catch {
      if (pathname==='/' || !extname(pathname)) {
        try {
          const index = await readFile(resolve(STATIC_ROOT,'index.html'));
          response.writeHead(200,{'content-type':MIME['.html'],'cache-control':'no-cache','x-content-type-options':'nosniff'});
          response.end(index); return;
        } catch {
          response.writeHead(503,{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'});
          response.end('HSoCrack Activity files are not built yet. Start with npm start so the prestart build can run.'); return;
        }
      }
      response.writeHead(404,{'content-type':'text/plain; charset=utf-8'}).end('Not found');
    }
  }
  async handle(request,response) {
    const url = new URL(request.url || '/','http://localhost');
    if (request.method==='POST' && url.pathname==='/api/token') {
      try {
        const body = await readJson(request);
        const code = String(body.code || '').trim();
        if (!code || code.length>4096) return json(response,400,{error:'A valid Discord authorization code is required.'});
        return json(response,200,{access_token:await this.exchangeCode(code)});
      } catch (error) {
        return json(response,error.status || 500,{error:sanitizeText(error.message || 'Discord authorization failed.',240)});
      }
    }
    if (request.method==='GET' && ['/api/activity/state','/api/artwork'].includes(url.pathname)) {
      try {
        await this.authenticatedUser(request);
        this.requireConfiguredGuild(url);
        if (url.pathname==='/api/artwork') {
          const result = await this.artwork(url.searchParams.get('url'));
          response.writeHead(200,{'content-type':result.contentType,'cache-control':'private, max-age=300','x-content-type-options':'nosniff'});
          response.end(result.bytes); return;
        }
        return json(response,200,await this.activityState());
      } catch (error) {
        return json(response,error.status || 500,{error:sanitizeText(error.message || 'Activity request failed.',240)});
      }
    }
    if (request.method!=='GET' && request.method!=='HEAD') return response.writeHead(405,{allow:'GET, HEAD, POST'}).end('Method not allowed');
    await this.serveStatic(url.pathname,response);
  }
}
