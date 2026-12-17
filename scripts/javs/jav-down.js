// ==UserScript==
// @name         jav-down
// @namespace    http://tampermonkey.net/
// @version      0.23
// @description  Click to download video
// @author       Akuma
// @match        https://tktube.com/embed/*
// @match        https://tktube.com/*/embed/*
// @match        https://javtiful.com/embed/*
// @match        https://javtiful.com/video/*
// @match        https://missav.ai/*
// @match        https://rule34video.com/video/*
// @icon         data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==
// @grant        GM.setClipboard
// @grant        GM_xmlhttpRequest
// @connect      tktube.com
// @connect      javtiful.com
// @connect      fast-stream.jav.si
// @connect      cdn.jav.si
// @connect      cloudflarestorage.com
// @connect      *
// @require      https://raw.githubusercontent.com/SetaShinsuke/tamper-akuma/master/utils/utils.js
// @require      https://raw.githubusercontent.com/SetaShinsuke/tamper-akuma/master/utils/net-helper.js
// @updateURL    https://raw.githubusercontent.com/SetaShinsuke/tamper-akuma/master/scripts/javs/jav-down.js
// @downloadURL  https://raw.githubusercontent.com/SetaShinsuke/tamper-akuma/master/scripts/javs/jav-down.js
// ==/UserScript==

// body: {video_id: xxx}
// let API_TIFUL = `https://javtiful.com/ajax/get_cdn`;
// let API_TIFUL = `https://javtiful.com/ajax/embed_cdn`; // 2025.9.7 更新接口
// let API_TIFUL = `https://javtiful.com/video/{VIDEO_ID}/playback`; // 2026.10.23 更新接口，需要 ticket 参数
// let ticket = JSON.parse(document.querySelector(`#watch-config`).innerHTML)['playback']['ticket']
// let API_TIFUL = `https://javtiful.com/video/playback`; // 2026.12.7 更新接口，无需 video_id，包含 token 参数无需手动提供
let API_TIFUL = `https://javtiful.com/video/{VIDEO_ID}/playback`; // 2026.12.12 接口回滚，仍需要 ticket 参数
let TIFUL_HOST = `https://javtiful.com`;

let referer = getReferer();
// content-type 必要
var HEADERS = {
    "Content-Type": 'application/x-www-form-urlencoded; charset=UTF-8',
    "Referer": referer
};

(function () {
    'use strict';
    console.log('Starting inject...');
    removeShade();
    // 注入 Netter
    unsafeWindow.NETTER = new NetHelper();
    // Missav 单独拿出来
    if (location.hostname === 'missav.ai') {
        // fetchMissUrls();
        console.log(`暂时禁用 fetchMissUrls() `);
        return;
    } else if (location.hostname === 'rule34video.com') {
        fetchRule34();
        return;
    }

    // 跳过 tiful embed 页面
    let isEmbed = /embed/.test(window.location.pathname);
    // if (location.hostname === 'javtiful.com' && isEmbed) {
    //     console.log(`Javtiful embed deprecated!`);
    //     return;
    // }
    // 添加按钮
    let alpha = 1;
    if (window.location.hostname === 'javtiful.com' && !getQuery('v_name')) { // 没有v_name字段，透明度0
        alpha = 0;
    }
    if (isEmbed) {
        alpha = 1;
    }
    let onClick = async (event, doSize) => {
        let fileName = getQuery('v_name');
        let resolution = '-720P';
        let size = '--m';
        let videoUrl = undefined;
        switch (window.location.hostname) {
            case 'tktube.com':
                // await fetchTubeUrl(doSize).then(res => {
                //     videoUrl = res.url;
                //     size = res.size;
                // });
                break;
            case 'javtiful.com':
                await fetchTifulUrl(doSize, isEmbed).then(res => {
                    console.log(`res.url: \n${res.url}`);
                    videoUrl = res.url;
                    size = res.size;
                });
                break;
        }
        console.log(`get ext: \n${videoUrl}`);
        let ext = getExtByUrl(videoUrl);
        if (!ext) {
            ext = '.mp4';
        }
        fileName = `${fileName}${resolution}${ext}`;
        if (size) {
            event.target.innerText = `下载视频(${size})`;
        }
        // let idmLink = `akuma-idm://${videoUrl}?file_name___${fileName}${resolution}${ext}`;
        // 2025.2.23 转义=&
        // videoUrl = videoUrl.replace('=', '%3D').replace('&', '%26');
        videoUrl = videoUrl.replaceAll('=', '%3D').replaceAll('&', '%26');
        console.log(videoUrl);
        let idmLink = `akuma-idm://` + videoUrl + '-----' + fileName;
        window.open(idmLink, '_self');
        console.log(`link:\n`, idmLink);
    };

    addButton('下载视频', { 'left': '1%' }, e => {
        onClick(e, false);
    }, alpha);
    addButton('获取视频大小', { 'left': '1%', 'top': '8%' }, e => {
        onClick(e, true);
    }, alpha);

    console.log(`Buttons added`);
})();

function fetchTifulUrl(doSize = false, isEmbed = false) {
    return new Promise((resolve, reject) => {
        let finalUrl;
        // video_id 最初是页面自带的变量，现在需要手动获得
        let video_id = window.location.pathname.match(/(\/video\/|\/embed\/)(\d+)/);
        if (video_id.length > 2) {
            video_id = video_id[2];
        } else {
            console.log(`No video id`);
        }
        let ticket;
        // let playbackPath;
        try {
            ticket = JSON.parse(document.querySelector(`#watch-config`).innerHTML)['playback']['ticket'];
            // playbackPath = JSON.parse(document.querySelector(`#watch-config`).innerHTML)['playback']['endpoint'];
        } catch (err) {
            console.log(`No ticket`);
        }

        // if (isEmbed && video_id) {
        if (video_id && ticket) {
        // if (video_id && playbackPath) {
            // isEmbed = true 时，通过 POST 方法获取 finalUrl
            let videoId = video_id;
            console.log(`videoId: ${videoId}`);
            let url = API_TIFUL.replace(`{VIDEO_ID}`, videoId);
            // let url = `${TIFUL_HOST}${playbackPath}`;
            console.log(`API url: ${url}`);

            GM_xmlhttpRequest({
                method: 'POST',
                url: url,
                data: `ticket=${ticket}`,
                headers: HEADERS,
                onload: function (response) {
                    console.log(response.responseText);
                    var resJson = JSON.parse(response.responseText);
                    // finalUrl = resJson.playlists;
                    finalUrl = resJson.sources[0].src;

                    processFinalUrl(finalUrl);
                },
                onerror: function (err) {
                    console.log(`获取视频地址出错:`);
                    console.log(err);
                    reject(err);
                }
            });
        } else { // 没有 ticket，点击播放后从 <video> 里找 src
            // isEmbed = false 时，直接从 video source 获取
            console.log(`无 ticket，从 <video> 获取 src`);
            finalUrl = document.querySelector(`video source`)?.src;
            if (!finalUrl){
                console.log(`Video source is null`);
                alert(`需要先点击播放！`);
                reject(`Video source is null`);
                return;
            }
            processFinalUrl(finalUrl);
        }

        function processFinalUrl(_url) {
            let url = _url;
            console.log(`Process final url: ${url}`);
            if (!url.startsWith('https://javtiful.com')) {
                url = `https://javtiful.com${url}`;
                console.log(`fixed url: ${url}`);
            }
            if (!doSize) {
                resolve({
                    url: url,
                    size: ''
                });
                return;
            }
            fetchFileSize(url).then(_size => {
                resolve({
                    url: url,
                    size: _size
                });
            }).catch(err => reject(err));
        }
    });
}

function fetchFileSize(finalUrl) {
    console.log(`Fetch file size, url: ${finalUrl}`);
    return new Promise((resolve, reject) => {
        let aborted = false; // 标志位，用于忽略回调
        let req = GM_xmlhttpRequest({
            method: 'get',
            url: finalUrl,
            headers: HEADERS,
            onloadstart: function (response) {
                console.log('on load start: ');
                console.log(response);
            },
            onreadystatechange: function (response) {
                // 0请求未初始化; 1连接已建立; 2请求已接收; 3请求处理中; 4请求已完成
                console.log(`onreadystatechange`);
                console.log(response)
                if (aborted) {
                    console.log(`aborted, ignoring callback...`);
                    return
                }
                unsafeWindow.res = response;
                if (response.readyState === 2 || response.readyState === 3) {
                    let contentLength = response.responseHeaders.match(/\ncontent-length:(.*)\r?\n/);
                    if (!contentLength || contentLength.length < 2) {
                        console.log(`Error getting content length, headers: `);
                        console.log(response.responseHeaders);
                        reject(new Error(`Error getting content length, headers`));
                        return
                    }
                    contentLength = parseInt(contentLength[1]);
                    console.log(`contentLength int: ${contentLength}`);
                    // 大概率onprogress和onload也拿不到，直接给个0m并中断请求
                    // if (contentLength <= 0) { 
                    //     console.log(`content-length = 0, continue request...`);
                    //     return
                    // }
                    contentLength = `${(contentLength / 1024 / 1024).toFixed(2)}m`;
                    // document.querySelector('#btnCopy').innerHTML = `Copy (${contentLength})`;
                    console.log(`Video size: ${contentLength}`);
                    req.abort();
                    aborted = true;
                    resolve(contentLength);
                }
            },
            onprogress: function (progress) {
                console.log(`onProgress, total: `, progress.total);
                if (aborted) {
                    console.log(`aborted, ignoring callback...`);
                    return
                }
                let contentLength = parseInt(progress.total);
                contentLength = `${(contentLength / 1024 / 1024).toFixed(2)}m`;
                // document.querySelector('#btnCopy').innerHTML = `Copy (${contentLength})`;
                req.abort();
                aborted = true;
                console.log(req);
                console.log(`Video size: ${contentLength}`);
                resolve(contentLength);
            },
            onload: function (response) {
                // 貌似失效了，现在改在 onReadyStateChange 里判断
                console.log(`onload: `);
                console.log(response);
                if (aborted) {
                    console.log(`aborted, ignoring callback...`);
                    return
                }
                unsafeWindow.onLoadRes = response;
                let contentLength = -1;
                if (response.responseText) {
                    contentLength = response.responseHeaders.match(/\r\ncontent-length: .*\r\n/)[0];
                    contentLength = contentLength.replace(/\r\n/g, '').replace('content-length: ', '');
                    contentLength = parseInt(contentLength);
                }
                if (contentLength <= 0) {
                        console.log(`onload, no content-length, abort request...`);
                        resolve('??m');
                        req.abort();
                        aborted = true;
                        return
                }
                contentLength = `${(contentLength / 1024 / 1024).toFixed(2)}m`;
                // document.querySelector('#btnCopy').innerHTML = `Copy (${contentLength})`;
                console.log(`Video size: ${contentLength}`);
                resolve(contentLength);                 
            },
            onerror: function (err) {
                console.log(`获取视频大小出错:`);
                console.log(err);
                reject(err);
            },
            onabort: function (response) {
                console.log(`onabort`);
                console.log(response)
            },
            ontimeout: function (response) {
                console.log(`ontimeout`);
                console.log(response)
            }
        });
    });
}

function fetchMissUrls() {
    // 或者（需要点击播放后） document.querySelector('.plyr__preview-thumb__image-container img').src
    runWhenLoaded('.plyr__controls', ctrls => {
        let urls = [];
        ['1080p', '720p', '480p', '360p'].forEach(quality => {
            if (ctrls.innerHTML.includes(quality)) {
                urls.push({
                    quality: `${quality}`,
                    url: hls.url.replace(/playlist/, `${quality}/video`)
                });
            }
        });
        console.log('urls: ', urls);
        let pos = 0;
        urls.forEach(_url => {
            addButton(`复制 ${_url.quality}`, {
                'left': '1%',
                'top': `${1 + (pos * 8)}%`
            }, e => {
                console.log('点击复制', _url);
                copyToClipboard(_url.url);
                toast(`链接已复制 ${_url.quality}`);
            });
            pos += 1;
        });
    });
}

function fetchRule34() {
    let pos = 0;
    ['_url', '_alt_url', '_alt_url2', '_alt_url3'].forEach(alt => {
        let quality = flashvars[`video${alt}_text`];
        let videoUrl = flashvars[`video${alt}`];
        if (quality && videoUrl) {
            addButton(`下载 ${quality}`, {
                'left': '1%',
                'top': `${1 + (pos * 8)}%`
            }, e => {
                console.log('点击下载', videoUrl);
                // copyToClipboard(videoUrl);
                let fileName = getQuery('v_name');
                let ext = getExtByUrl(videoUrl);
                fileName = `${fileName}-${quality}${ext}`;
                console.log('Filename:', fileName);
                copyToClipboard(fileName);
                toast(`文件名已复制 ${quality}`);
                window.open(videoUrl, '_blank');
            });
            pos += 1;
        }
    });
}

function removeShade() {
    console.log(`remove ad shade`);
    // 隐藏上层遮罩
    var divs = document.querySelectorAll('div');
    var ad = divs[divs.length - 1];
    console.log(ad);
    if (/crx-mouse/.test(ad.id)) {
        console.log("Skip crs-mouse div");
        return;
    }
    if (ad.style['opacity'] !== '' || ad.style['opacity'] === '0.01') {
        ad.style['display'] = 'none';
    }
}

// function fetchTubeUrl(doSize = false) {
//     return new Promise((resolve, reject) => {
//         let url = flashvars.video_alt_url;
//         console.log(`flashvars.video_alt_url: ${url}`);
//         if (!url || url.length === 0) {
//             alert("Get URL fail!");
//             reject(new Error(`Video alt url is empty`));
//         }
//         GM_xmlhttpRequest({
//             method: 'head',
//             url: url,
//             headers: HEADERS,
//             // onreadystatechange(response){
//             //     // 0请求未初始化; 1连接已建立; 2请求已接收; 3请求处理中; 4请求已完成
//             //     console.log(`onreadystatechange`);
//             //     console.log(response)
//             //     unsafeWindow.res = response;
//             // },
//             onload: function (response) {
//                 var finalUrl = response.finalUrl;
//                 console.log('FinalUrl: ', finalUrl);
//                 if (!doSize) {
//                     resolve({
//                         url: finalUrl,
//                         size: ''
//                     });
//                     return
//                 }
//                 fetchFileSize(finalUrl).then(_size => {
//                     resolve({
//                         url: finalUrl,
//                         size: _size
//                     });
//                 }).catch(err => reject(err));
//             },
//             onerror: function (err) {
//                 console.log(`获取视频地址出错:`);
//                 console.log(err);
//                 reject(err);
//             }
//         });
//     })
// }
