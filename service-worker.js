/**
 * Welcome to your Workbox-powered service worker!
 *
 * You'll need to register this file in your web app and you should
 * disable HTTP caching for this file too.
 * See https://goo.gl/nhQhGp
 *
 * The rest of the code is auto-generated. Please don't update this file
 * directly; instead, make changes to your Workbox build configuration
 * and re-run your build process.
 * See https://goo.gl/2aRDsh
 */

importScripts("/Paper_Mind_3D/workbox-v4.3.1/workbox-sw.js");
workbox.setConfig({modulePathPrefix: "/Paper_Mind_3D/workbox-v4.3.1"});

importScripts(
  "/Paper_Mind_3D/precache-manifest.5460d00a3a4f85808f6f8a9200b5dbac.js"
);

workbox.core.setCacheNameDetails({prefix: "penzil"});

workbox.core.skipWaiting();

workbox.core.clientsClaim();

/**
 * The workboxSW.precacheAndRoute() method efficiently caches and responds to
 * requests for URLs in the manifest.
 * See https://goo.gl/S9QRab
 */
self.__precacheManifest = [].concat(self.__precacheManifest || []);
workbox.precaching.precacheAndRoute(self.__precacheManifest, {});
