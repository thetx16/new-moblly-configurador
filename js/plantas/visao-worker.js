'use strict';
importScripts('/js/plantas/visao.js?v=2');
self.onmessage=e=>{try{const {pixels,width,height}=e.data;self.postMessage({candidates:FloorplanVision.detect(new Uint8Array(pixels),width,height)})}catch{self.postMessage({candidates:[]})}};
