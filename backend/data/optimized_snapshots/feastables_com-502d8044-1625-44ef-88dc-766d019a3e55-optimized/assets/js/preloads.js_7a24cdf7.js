
    (function() {
      var preconnectOrigins = ["https://cdn.shopify.com","https://extensions.shopifycdn.com"];
      var scripts = ["/cdn/shopifycloud/checkout-web/assets/c1/polyfills.CgsWKOqO.js","/cdn/shopifycloud/checkout-web/assets/c1/app.oIULbOis.js","/cdn/shopifycloud/checkout-web/assets/c1/dist-vendor.DEg-Du23.js","/cdn/shopifycloud/checkout-web/assets/c1/browser.Blv1NClA.js","/cdn/shopifycloud/checkout-web/assets/c1/utilities-FullScreenBackground.Dtw-AkWI.js","/cdn/shopifycloud/checkout-web/assets/c1/graphql-unactionable-errors.CTtb6GFr.js","/cdn/shopifycloud/checkout-web/assets/c1/actions-shop-discount-offer.BBIdeLIn.js","/cdn/shopifycloud/checkout-web/assets/c1/utilities-alternativePaymentCurrency.yhuFKehg.js","/cdn/shopifycloud/checkout-web/assets/c1/utilities-shared.DbT-r34C.js","/cdn/shopifycloud/checkout-web/assets/c1/utils-BusinessCustomerShippingAddressManager.DAEBSL7b.js","/cdn/shopifycloud/checkout-web/assets/c1/helpers-shared.D6VsTIuy.js","/cdn/shopifycloud/checkout-web/assets/c1/shop-pay-usePostPurchase.BXmK5SS2.js","/cdn/shopifycloud/checkout-web/assets/c1/images-flag-icon.C_eXYJRt.js","/cdn/shopifycloud/checkout-web/assets/c1/images-payment-icon.D2Fpq5Mq.js","/cdn/shopifycloud/checkout-web/assets/c1/locale-en.De_zeoRq.js","/cdn/shopifycloud/checkout-web/assets/c1/page-OnePage.BDcexJfi.js","/cdn/shopifycloud/checkout-web/assets/c1/Captcha-MarketsProDisclaimer.Disz6lrk.js","/cdn/shopifycloud/checkout-web/assets/c1/Menu-CrossBorderConsolidation.DjlJQzpl.js","/cdn/shopifycloud/checkout-web/assets/c1/hooks-useShopPayButtonClassName.DmBnG8WY.js","/cdn/shopifycloud/checkout-web/assets/c1/icons-ShopPayLogo.BvyjSgdt.js","/cdn/shopifycloud/checkout-web/assets/c1/BuyWithPrimeChangeLink-VaultedPayment.CymH9F8V.js","/cdn/shopifycloud/checkout-web/assets/c1/DeliveryMacros-ShippingGroupsSummaryLine.BTk4-2mw.js","/cdn/shopifycloud/checkout-web/assets/c1/MerchandisePreviewThumbnail-StackedMerchandisePreview.l3uyMKu5.js","/cdn/shopifycloud/checkout-web/assets/c1/Map-PickupPointCarrierLogo.C32LnJLQ.js","/cdn/shopifycloud/checkout-web/assets/c1/hooks.B1dRdph5.js","/cdn/shopifycloud/checkout-web/assets/c1/PostPurchaseShouldRender-LocalizationExtensionField.DR7jj8NC.js","/cdn/shopifycloud/checkout-web/assets/c1/graphql-useShowShopPayOptin.BqYNg8W3.js","/cdn/shopifycloud/checkout-web/assets/c1/hooks-ShopPayOptInDisclaimer.CfM86zCo.js","/cdn/shopifycloud/checkout-web/assets/c1/hooks-RememberMeDescriptionText.DkXT6raR.js","/cdn/shopifycloud/checkout-web/assets/c1/utilities-MobileOrderSummary.aNH3CYoI.js","/cdn/shopifycloud/checkout-web/assets/c1/hooks-OrderEditVaultedDelivery.DOapBUsU.js","/cdn/shopifycloud/checkout-web/assets/c1/captcha-SeparatePaymentsNotice.Be7pSkF-.js","/cdn/shopifycloud/checkout-web/assets/c1/types-useHasOrdersFromMultipleShops.DkGXa64Y.js","/cdn/shopifycloud/checkout-web/assets/c1/shopPaySessionTokenStorage-Page.DVVXRtw1.js","/cdn/shopifycloud/checkout-web/assets/c1/utilities-PaymentButtons.DIT6FcWw.js","/cdn/shopifycloud/checkout-web/assets/c1/icons-OffsitePaymentFailed.kN7rcDV4.js","/cdn/shopifycloud/checkout-web/assets/c1/StockProblems-StockProblemsLineItemList.Dvahf6A_.js","/cdn/shopifycloud/checkout-web/assets/c1/redemption-useShopCashCheckoutEligibility.UeuMxx0p.js","/cdn/shopifycloud/checkout-web/assets/c1/negotiated-ShipmentBreakdown.Bx8VYj6o.js","/cdn/shopifycloud/checkout-web/assets/c1/hooks-MerchandiseModal.BNl5fFgI.js","/cdn/shopifycloud/checkout-web/assets/c1/utilities-shipping-options.KHgQ6VhY.js","/cdn/shopifycloud/checkout-web/assets/c1/graphql-DutyOptions.DdNGmKhE.js","/cdn/shopifycloud/checkout-web/assets/c1/DeliveryInstructionsFooter-ShippingMethodSelector.D2irhrZ5.js","/cdn/shopifycloud/checkout-web/assets/c1/hooks-SubscriptionPriceBreakdown.CLbWvabD.js","/cdn/shopifycloud/checkout-web/assets/c1/component-RuntimeExtension.CuEaj4pI.js","/cdn/shopifycloud/checkout-web/assets/c1/DatePicker-AnnouncementRuntimeExtensions.UqDSnQwX.js","/cdn/shopifycloud/checkout-web/assets/c1/standard-rendering-extension-targets.D8Righsz.js","/cdn/shopifycloud/checkout-web/assets/c1/esm-browser-v4.BKrj-4V8.js","/cdn/shopifycloud/checkout-web/assets/c1/ExtensionsInner.J-dKxpxG.js","/cdn/shopifycloud/checkout-web/assets/c1/adapter-NoAddressLocationFullDetour.B13F6m0v.js"];
      var styles = ["/cdn/shopifycloud/checkout-web/assets/c1/assets/app.Ct4r0T82.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/FullScreenBackground.CfHxiIwO.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/usePostPurchase.aXXv0q5D.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/OnePage.CqEBJWPh.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/CrossBorderConsolidation.LuHtqm8n.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/LocalizationExtensionField.oEoBAbtG.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/MobileOrderSummary.Cko1fUoG.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/OrderEditVaultedDelivery.CSQKPDv7.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/useShopPayButtonClassName.BrcQzLuH.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/DutyOptions.LcqrKXE1.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/VaultedPayment.OxMVm7u-.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/PickupPointCarrierLogo.cbVP6Hp_.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/Page.BYM12A8B.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/OffsitePaymentFailed.BxwwfmsJ.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/StackedMerchandisePreview.D6OuIVjc.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/ShippingMethodSelector.B0hio2RO.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/SubscriptionPriceBreakdown.BSemv9tH.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/RuntimeExtension.DWkDBM73.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/AnnouncementRuntimeExtensions.V0VYEO4K.css","/cdn/shopifycloud/checkout-web/assets/c1/assets/NoAddressLocationFullDetour.D14orovx.css"];
      var fontPreconnectUrls = ["https://fonts.shopifycdn.com"];
      var fontPrefetchUrls = ["https://fonts.shopifycdn.com/inter/inter_n4.b2a3f24c19b4de56e8871f609e73ca7f6d2e2bb9.woff2?h1=ZmVhc3RhYmxlcy5jb20&hmac=32973f90cdb9d2151af61bfe5b83cbaeb3ec5c3ffcf11ea43ccfe7cf9257a982","https://fonts.shopifycdn.com/inter/inter_n7.02711e6b374660cfc7915d1afc1c204e633421e4.woff2?h1=ZmVhc3RhYmxlcy5jb20&hmac=76a00032e5ac065488de5be964ddc25cf8b2f6c0abd6d12f76b6827c775d352d","https://fonts.shopifycdn.com/prompt/prompt_n4.55d12409b69157fbb5a35f8e7fe8e1c49ef883c4.woff2?h1=ZmVhc3RhYmxlcy5jb20&hmac=8df1b0966d3e6451a6eab1fb1f00eeacf9f49a3ba9b41ca0a1abdcf45da82423","https://fonts.shopifycdn.com/prompt/prompt_n7.b02601183b05e61fa7be166e9ccbe02488df9d4e.woff2?h1=ZmVhc3RhYmxlcy5jb20&hmac=768f5bda67b8f05d10945772f94f9f9c7c49b2b26b2a3c45fc36cfe1665f7eaa"];
      var imgPrefetchUrls = ["https://cdn.shopify.com/s/files/1/0551/6060/2784/files/Feastables_Logo_2024_x320.png?v=1696022323"];

      function preconnect(url, callback) {
        var link = document.createElement('link');
        link.rel = 'dns-prefetch preconnect';
        link.href = url;
        link.crossOrigin = '';
        link.onload = link.onerror = callback;
        document.head.appendChild(link);
      }

      function preconnectAssets() {
        var resources = preconnectOrigins.concat(fontPreconnectUrls);
        var index = 0;
        (function next() {
          var res = resources[index++];
          if (res) preconnect(res, next);
        })();
      }

      function prefetch(url, as, callback) {
        var link = document.createElement('link');
        if (link.relList.supports('prefetch')) {
          link.rel = 'prefetch';
          link.fetchPriority = 'low';
          link.as = as;
          if (as === 'font') link.type = 'font/woff2';
          link.href = url;
          link.crossOrigin = '';
          link.onload = link.onerror = callback;
          document.head.appendChild(link);
        } else {
          var xhr = new XMLHttpRequest();
          xhr.open('GET', url, true);
          xhr.onloadend = callback;
          xhr.send();
        }
      }

      function prefetchAssets() {
        var resources = [].concat(
          scripts.map(function(url) { return [url, 'script']; }),
          styles.map(function(url) { return [url, 'style']; }),
          fontPrefetchUrls.map(function(url) { return [url, 'font']; }),
          imgPrefetchUrls.map(function(url) { return [url, 'image']; })
        );
        var index = 0;
        function run() {
          var res = resources[index++];
          if (res) prefetch(res[0], res[1], next);
        }
        var next = (self.requestIdleCallback || setTimeout).bind(self, run);
        next();
      }

      function onLoaded() {
        try {
          if (parseFloat(navigator.connection.effectiveType) > 2 && !navigator.connection.saveData) {
            preconnectAssets();
            prefetchAssets();
          }
        } catch (e) {}
      }

      if (document.readyState === 'complete') {
        onLoaded();
      } else {
        addEventListener('load', onLoaded);
      }
    })();
  