// ==UserScript==
// @name         Card-his-fork
// @namespace    http://tampermonkey.net/
// @version      0.1.0
// @description  按时间/最近条目录入卡牌记录
// @author       Akuma
// @match        https://steamcommunity.com/market/history*
// @icon         data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==
// @grant        GM_xmlhttpRequest
// @connect      192.168.0.120
// @require      https://raw.githubusercontent.com/SetaShinsuke/tamper-akuma/master/utils/utils.js
// @require      https://raw.githubusercontent.com/SetaShinsuke/tamper-akuma/master/utils/net-helper.js
// @updateURL    https://raw.githubusercontent.com/SetaShinsuke/tamper-akuma/master/scripts/games/card-his-fork.js
// @downloadURL  https://raw.githubusercontent.com/SetaShinsuke/tamper-akuma/master/scripts/games/card-his-fork.js
// ==/UserScript==

const HOST = `http://192.168.0.120:9292`;
const API_CARD = `${HOST}/api/steam_cards`;
const API_CARD_HISTORY = `${API_CARD}/histories`;

(function () {
    'use strict';
    console.log('Starting inject...');
    unsafeWindow.fork = fork;
    // fork('2026-8-1', '2026-10-1')
})();

async function fork(startDate, endDate = undefined) {
    let limitN = null;
    // 只有一个参数且是整数 → 取前 n 条
    if (endDate === undefined && Number.isInteger(startDate)) {
        limitN = startDate;
        if (limitN <= 0) { alert(`n 必须为正整数: ${limitN}`); return; }
        console.log(`[fork] 模式: 录入前 ${limitN} 条`);
    } else {
        // 日期模式：校验日期格式
        const isValid = (v) => v === undefined || v === null || v === '' || !isNaN(new Date(v).getTime());
        if (!isValid(startDate)) { alert(`startDate 格式无效: ${startDate}`); return; }
        if (!isValid(endDate)) { alert(`endDate 格式无效: ${endDate}`); return; }
        console.log(`[fork] 模式: 日期范围 ${startDate} ~ ${endDate}`);
    }

    let hisList = document.querySelectorAll(`div[style*='--grid-column: 1/-1']`);
    let netHelper = new NetHelper();
    let processed = 0;
    for (const his of hisList) {
        // n 模式：达到数量即停止
        if (limitN !== null && processed >= limitN) break;
        // 解析交易日期
        let dateText = his.querySelector(`div:nth-child(4)>span:nth-child(2)`)?.innerText;
        if (!dateText) { console.warn('未找到日期元素，跳过'); continue; }
        let date = dateText.replace(/[年月]/g, '-').replace(/日/, '');
        let now = new Date();
        date = new Date(Date.parse(date));
        if (isNaN(date.getTime())) { console.warn(`日期解析失败: "${dateText}"，跳过`); continue; }
        if (date.toLocaleDateString() === now.toLocaleDateString()) { // 日期为今日，应该是刚刚上架，把时间改成此刻
            date = now;
        }
        date = date.toISOString();
        // 日期模式：筛选日期
        if (limitN === null) {
            const d = new Date(date).getTime();
            if (startDate && d < new Date(startDate).getTime()) continue;
            if (endDate && d > new Date(endDate).getTime()) continue;
        }

        // 获取卡牌（先查是否已存在，不存在则新建）
        let link = his.querySelector('div>a').href;
        let uid = link.match(/\/market\/listings\/\d+\/(\d+.*)/)[1];
        let cardId = null;
        let queryRes;
        try {
            queryRes = await netHelper.get(API_CARD + `?uid=${uid}`);
        } catch (e) {
            console.error(e);
            alert(`查询卡牌失败，已中断: ${uid}`);
            return;
        }
        if (queryRes?.cards?.length > 0) {
            cardId = queryRes.cards[0].id;
            console.log(`卡牌已存在，uid: ${uid}, cardId: ${cardId}`);
        } else {
            let name = his.querySelector('div:nth-child(2)>div:nth-child(2)>a')?.innerText;
            let img = his.querySelector('a>img')?.src;
            let marketId = link.match(/market\/listings\/(\d+)\//)[1];
            let isFoil = /(\([fF]oil\)|%28[fF]oil.+%29)/.test(link);
            let cardData = { uid, name, img, market_id: marketId, foil: isFoil };
            console.log(`正在添加卡牌: \n`, cardData);
            let response = await netHelper.post(API_CARD, cardData);
            cardId = response.card.id;
            console.log(`已添加卡牌, cardId: ${cardId}`);
        }
        // 添加售出记录
        let kind = 'sell';
        let cardStatus = 2;
        let color = his.querySelector(`div:nth-child(1)>div`).style['color'];
        if (color === 'var(--color-green-9)') {
            kind = 'buy';
            cardStatus = 3; // 默认买了就是合成了   
        }
        let price = his.querySelector(`div:nth-child(5)>span:nth-child(2)`).innerText;
        price = price.replace(/¥(\s+)?/, '');
        price = price.replaceAll(',', ''); // 但是价格不太可能上千吧……
        price = parseInt(Number(price) * 100);
        let data = {
            card_id: cardId,
            kind: kind,
            price: price,
            count: 1,
            record_date: date
        }
        // if (extra) {
        //     data.extra = extra;
        // }
        if (cardStatus) { // 修改 card_status
            data.card_status = cardStatus;
        }
        console.log(data);
        try {
            const res = await netHelper.post(API_CARD_HISTORY, data);
            if (res.error) {
                console.log(res.error);
                alert('Error: ' + res.error);
                continue;
            }
            toast(`已添加记录!`);
        } catch (error) {
            console.log(error);
            alert(`记录添加失败!`);
            continue;
        }
        // 延迟一会再发请求
        await sleep(200);
        processed++;
    }
    console.log(`[fork] 完成，共处理 ${processed} 条`);
}
