"""stdin: the game's page; stdout: the same with what a published copy needs in its head. Arguments: the copy's name (main, v1.0) and its build id. Used by build-pages.sh."""
import sys
name, build = sys.argv[1:3]
page = sys.stdin.read()
# The site shares its address, and so its storage, with Pretty Dice: every copy keeps its own bag and tables. main uses the game's own names (md.*) as they are.
own = "k.indexOf('prettydice')===0||k.indexOf('pd.')===0" + ("" if name == 'main' else "||k.indexOf('md.')===0||k.indexOf('mostlydoomed.')===0")
shim = ("<script>(function(){var P='md@%s:',S=Storage.prototype,g=S.getItem,s=S.setItem,r=S.removeItem;"
        "function m(o,k){return o===localStorage&&typeof k==='string'&&(%s)?P+k:k}"
        "S.getItem=function(k){return g.call(this,m(this,k))};S.setItem=function(k,v){return s.call(this,m(this,k),v)};S.removeItem=function(k){return r.call(this,m(this,k))};})();</script>") % (name, own)
# A newer build is up: the start screen reloads by itself, once for each build (nothing is going on there), otherwise a small button offers it. Reloading keeps the game.
fresh = """<script>(function(){var B='%s',at=location.href.split(/[?#]/)[0].replace(/[^/]*$/,'')+'build.txt',box=null,no='';
function look(){if(document.hidden)return;fetch(at+'?t='+Date.now(),{cache:'no-store'}).then(function(r){return r.ok?r.text():B}).then(function(t){t=t.trim();if(!t||t===B||t===no||box)return;
var s=document.querySelector('.startscreen'),c=document.getElementById('charpanel');if(s&&s.offsetParent&&!(c&&!c.hidden)&&sessionStorage.getItem('md.fresh')!==t){sessionStorage.setItem('md.fresh',t);location.reload();return}
box=document.createElement('div');box.setAttribute('role','status');box.dataset.fresh='';box.style.cssText='position:fixed;z-index:9999;left:50%%;top:calc(env(safe-area-inset-top) + 6px);transform:translateX(-50%%);display:flex;background:#ffd166;border-radius:10px;box-shadow:0 2px 10px #000a;white-space:nowrap';
[['New build: reload',function(){location.reload()}],['\\u2715',function(){no=t;box.remove();box=null},'Not now']].forEach(function(b){var e=document.createElement('button');e.type='button';e.textContent=b[0];if(b[2])e.setAttribute('aria-label',b[2]);e.style.cssText='background:none;border:0;color:#14161a;font:600 15px system-ui;min-height:44px;min-width:44px;padding:0 12px';e.onclick=b[1];box.append(e)});document.body.append(box)}).catch(function(){})}
setInterval(look,30000);document.addEventListener('visibilitychange',look)})();</script>""" % build
page = page.replace('<head>', '<head><base href="b/%s/">' % build + shim + (fresh if name == 'main' else ''), 1)
if 'rel="icon"' not in page:   # a release from before the icon (MD-283): the site's own, from b/<build>/
    page = page.replace('<title>', '<link rel="icon" href="../../../icon/icon-32.png" sizes="32x32" type="image/png"><link rel="icon" href="../../../icon/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="../../../icon/touch-180.png"><title>', 1)
assert '<base ' in page
sys.stdout.write(page)
