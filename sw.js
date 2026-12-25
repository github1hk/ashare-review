/* A股每日复盘工作台 — Service Worker
   策略：
   - 同源应用外壳（HTML / 图标 / manifest）：网络优先，失败回退缓存，保证更新及时又能离线打开
   - 跨域行情接口：完全不拦截，永远走网络（复盘数据必须实时，缓存会让数字变成旧的）
*/
var CACHE = "ashare-shell-v2";
var SHELL = [
  "./",
  "./a-share-review.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* 单个文件失败不影响整体安装 */
      return Promise.all(SHELL.map(function (u) {
        return c.add(new Request(u, { cache: "reload" })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;

  var url;
  try { url = new URL(req.url); } catch (err) { return; }

  /* 只处理同源：行情接口一律放行给网络 */
  if (url.origin !== self.location.origin) return;

  /* 页面导航：网络优先，离线回退到缓存的入口页 */
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || caches.match("./a-share-review.html") || caches.match("./");
        });
      })
    );
    return;
  }

  /* 静态资源：缓存优先，后台顺带更新 */
  e.respondWith(
    caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
