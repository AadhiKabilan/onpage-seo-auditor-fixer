/*!
 * swiped-events.js - v@version@
 * Pure JavaScript swipe events
 * https://github.com/john-doherty/swiped-events
 * @inspiration https://stackoverflow.com/questions/16348031/disable-scrolling-when-touch-moving-certain-element
 * @author John Doherty <www.johndoherty.info>
 * @license MIT
 */
(function(window,document){'use strict';if(typeof window.CustomEvent!=='function'){window.CustomEvent=function(event,params){params=params||{bubbles:!1,cancelable:!1,detail:undefined};var evt=document.createEvent('CustomEvent');evt.initCustomEvent(event,params.bubbles,params.cancelable,params.detail);return evt};window.CustomEvent.prototype=window.Event.prototype}
document.addEventListener('touchstart',handleTouchStart,!1);document.addEventListener('touchmove',handleTouchMove,!1);document.addEventListener('touchend',handleTouchEnd,!1);var xDown=null;var yDown=null;var xDiff=null;var yDiff=null;var timeDown=null;var startEl=null;function handleTouchEnd(e){if(startEl!==e.target)return;var swipeThreshold=parseInt(getNearestAttribute(startEl,'data-swipe-threshold','20'),10);var swipeUnit=getNearestAttribute(startEl,'data-swipe-unit','px');var swipeTimeout=parseInt(getNearestAttribute(startEl,'data-swipe-timeout','500'),10);var timeDiff=Date.now()-timeDown;var eventType='';var changedTouches=e.changedTouches||e.touches||[];if(swipeUnit==='vh'){swipeThreshold=Math.round((swipeThreshold/100)*document.documentElement.clientHeight)}
if(swipeUnit==='vw'){swipeThreshold=Math.round((swipeThreshold/100)*document.documentElement.clientWidth)}
if(Math.abs(xDiff)>Math.abs(yDiff)){if(Math.abs(xDiff)>swipeThreshold&&timeDiff<swipeTimeout){if(xDiff>0){eventType='swiped-left'}else{eventType='swiped-right'}}}else if(Math.abs(yDiff)>swipeThreshold&&timeDiff<swipeTimeout){if(yDiff>0){eventType='swiped-up'}else{eventType='swiped-down'}}
if(eventType!==''){var eventData={dir:eventType.replace(/swiped-/,''),touchType:(changedTouches[0]||{}).touchType||'direct',xStart:parseInt(xDown,10),xEnd:parseInt((changedTouches[0]||{}).clientX||-1,10),yStart:parseInt(yDown,10),yEnd:parseInt((changedTouches[0]||{}).clientY||-1,10)};startEl.dispatchEvent(new CustomEvent('swiped',{bubbles:!0,cancelable:!0,detail:eventData}));startEl.dispatchEvent(new CustomEvent(eventType,{bubbles:!0,cancelable:!0,detail:eventData}))}
xDown=null;yDown=null;timeDown=null}
function handleTouchStart(e){if(e.target.getAttribute('data-swipe-ignore')==='true')return;startEl=e.target;timeDown=Date.now();xDown=e.touches[0].clientX;yDown=e.touches[0].clientY;xDiff=0;yDiff=0}
function handleTouchMove(e){if(!xDown||!yDown)return;var xUp=e.touches[0].clientX;var yUp=e.touches[0].clientY;xDiff=xDown-xUp;yDiff=yDown-yUp}
function getNearestAttribute(el,attributeName,defaultValue){while(el&&el!==document.documentElement){var attributeValue=el.getAttribute(attributeName);if(attributeValue){return attributeValue}
el=el.parentNode}
return defaultValue}}(window,document))