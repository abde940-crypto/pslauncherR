(function(){
  // iPhones before iOS 15.4 lack these.
  if(!Object.hasOwn) Object.hasOwn=function(o,k){return Object.prototype.hasOwnProperty.call(o,k)};
  if(!window.structuredClone) window.structuredClone=function(v){return v===undefined?v:JSON.parse(JSON.stringify(v))};
  [Array,String].forEach(function(C){if(!C.prototype.at) Object.defineProperty(C.prototype,'at',{configurable:true,writable:true,value:function(i){i=Math.trunc(i)||0;return this[i<0?this.length+i:i]}})});
  if(document.documentElement.classList.contains("browser-only")) return;
  ["/js/bundles/chunk-DUYF5GVP.js?v=l202-40","/js/bundles/chunk-73QWQQC7.js?v=l202-40","/js/bundles/chunk-6H3MMM2L.js?v=l202-40","/js/bundles/chunk-GFGPM4PE.js","/js/bundles/chunk-6MDULJQZ.js","/js/bundles/app-UICA6XJ4.js?v=l202-40","/js/bundles/chunk-7V3JHAT6.js?v=l202-40","/js/bundles/chunk-K3TVEB4T.js","/js/bundles/chunk-WJW7IMBI.js","/js/bundles/chunk-TF5F5XIM.js?v=l202-40","/js/bundles/chunk-NAAHGWBA.js?v=l202-40","/js/bundles/ps5icons-XEDOWJJY.js"].forEach(function(u){var l=document.createElement("link");l.rel="modulepreload";l.href=u;document.head.appendChild(l)});
  document.querySelectorAll("script[data-launch]").forEach(function(tag){
    var script=document.createElement("script");
    script.async=false;
    if(tag.dataset.module) script.type="module";
    ["integrity","crossorigin","data-cf-beacon","data-media-version"].forEach(function(key){
      if(tag.hasAttribute(key)) script.setAttribute(key,tag.getAttribute(key));
    });
    // A script lost on a weak connection: load the page once more, not a screen that never goes on.
    if(tag.dataset.module) script.onerror=function(){try{if(sessionStorage.getItem("vion.again"))return;sessionStorage.setItem("vion.again","1");location.reload()}catch(e){}};
    script.src=tag.dataset.launch;
    document.head.appendChild(script);
  });
})();
