// JavaScript Document
// DISABLE/ENABLE NAV TOGGLE
var mobileNavVisible = 768;
function toggleNav($obj) {
    if ($obj.width() > mobileNavVisible) {
        $('#toggleNav, [for="toggleNav"]').prop('disabled', true).attr('aria-hidden', true).addClass('disabled');
    } else {
        $('#toggleNav, [for="toggleNav"]').prop('disabled', false).removeAttr('aria-hidden').removeClass('disabled');
    }
}

const MobileNavStack = {
    stack: [],
    button: document.querySelector('.main-nav-back-to-nemu-cta'),
    titleElement: document.querySelector(".active-manu-title"),
    tier: 0,

    init() {
        if (!this.button) return;
        this.button.addEventListener('click', () => this.goBack());
    },

    push(popupMenuInstance) {
        if (this.tier == popupMenuInstance.tier) return;
       
        this.stack.push(popupMenuInstance);
        this.tier = popupMenuInstance.tier;
        this.updateUI();
    },

    goBack() {
        const topMenu = this.stack.pop();
        this.tier = this.tier - 1;

        if (topMenu) {
            topMenu.closeMobile();
        }

        this.updateUI();
    },

    updateUI() {
        if (this.stack.length > 0) {
            this.button.classList.add('button-active');
            const currentMenu = this.stack[this.stack.length - 1];
            this.titleElement.innerText = currentMenu.controller.domNode.innerText;
        } else {
            this.button.classList.remove('button-active');
            this.titleElement.innerText = '';
        }
    },

    clear() {
        if (!this.stack.length) return;

        this.goBack();
        this.tier = 0;
        this.stack = [];
        this.updateUI();
    }
};

MobileNavStack.init();

const MenuManager = {
    selectors: {
        button: '.mobile-btn',
        menu: '.nav-wrap',
        logo: '.mobile-logo',
        search: '.mobile-search'
    },

    getMenuElements: function(event) {
        const button = (event && event.currentTarget) || document.querySelector(this.selectors.button);
        const menu = document.querySelector(this.selectors.menu);
        const logo = document.querySelector(this.selectors.logo);
        const search = document.querySelector(this.selectors.search);

        return [ button, menu, logo, search ];
    },

    toggle: function(event) {
        const elements = this.getMenuElements(event);
        const [ button, menu ] = elements;
        
        if (!button || !menu) return;

        const isOpen = button.getAttribute('data-isopen') === "true";
        const newState = !isOpen;

        button.setAttribute('data-isopen', newState);

        if (newState) {
            this._openMenu(elements);
        } else {
            this._closeMenu(elements);
        }

        if (event && event.preventDefault) {
            event.preventDefault();
        }

        button.setAttribute('data-isopen', `${newState}`);

        document.dispatchEvent(new CustomEvent('requestMenuOpen', { 
            detail: { isOpen: newState } 
        }));
    },

    _openMenu: function(elements) {
        elements.forEach(el => el?.classList.add('menu-open'));

        const [ menu ] = elements;
        menu.setAttribute('aria-expanded', 'true');
        menu.setAttribute('aria-label', 'close menu');
    },

    _closeMenu: function(elements) {
        elements.forEach(el => el?.classList.remove('menu-open'));

        const [ button, menu ] = elements;
        menu.setAttribute('aria-expanded', 'false');
        menu.setAttribute('aria-label', 'open menu');
        menu.setAttribute('tabindex', '-1');

        button.focus();
        MobileNavStack.clear();
    },

    _clearMenu: function() {
        const elements = this.getMenuElements();

        elements.forEach(el => el?.classList.remove('menu-open'));

        const [ button, menu ] = elements;

        menu.setAttribute('aria-expanded', 'false');
        menu.setAttribute('aria-label', 'open menu');
        menu.setAttribute('tabindex', '-1');

        document.removeEventListener('requestMenuOpen', function(){});

        button.setAttribute('data-isopen', 'false');
        // set focus outside the menu
        document.body.focus();
    }
};

const LogoManager = {
    config: {
        logoSelector: 'figure.logo a',
        leftNeighborSelector: '.menu.left-menu',
        rightNeighborSelector: '.menu.right-menu'
    },

    init: function() {
        this.logo = document.querySelector(this.config.logoSelector);
        if (!this.logo) return;

        this._boundKeydown = this.handleKeydown.bind(this);
        this.logo.addEventListener('keydown', this._boundKeydown);
    },

    handleKeydown: function(event) {
        if (window.innerWidth < 992) return;

        let target = null;

        if (event.key === 'ArrowRight') {
            target = document.querySelector(this.config.rightNeighborSelector).firstElementChild.firstElementChild;
        } else if (event.key === 'ArrowLeft') {
            target = document.querySelector(this.config.leftNeighborSelector).lastElementChild.firstElementChild;
        }

        if (target) {
            event.preventDefault();
            target.focus();
        }
    },

    destroy: function() {
        if (this.logo) {
            this.logo.removeEventListener('keydown', this._boundKeydown);
        }
    }
};

LogoManager.init();

const SearchController = {
    selectors: {
        closeBtn: '.slide-wrap .close',
        input: '.cmp-search__input',
        slideWrap: '.slide-wrap',
        topNav: 'nav.top-nav',
        trigger: 'button.search',
    },

    _boundTrap: null,
    _lastTrigger: null,
    _activeWrapper: null,
    _searchInput: null,
    _focusTrap: [],

    init: function() {
        this.topNav = document.querySelector(this.selectors.topNav);
        this._searchInput = this.topNav.querySelector(this.selectors.input);
    },

    _buildFocusTrap: function() {
        // 1. Get the detached input
        this._focusTrap = [ this._searchInput ];
        
        // 2. Get dynamic search results (if they exist)
        const searchResults = Array.from(document.querySelectorAll('.cmp-search__item, [data-cmp-hook-search="item"]'));

        if (searchResults.length > 0) {
            this._focusTrap.push(...searchResults);
        }

        // 3. Get the wrapper buttons (Submit and Close)
        const wrapperItems = Array.from(this._activeWrapper.querySelectorAll('button, a'))
            .filter(el => !el.classList.contains('search')); 

        const submitBtn = wrapperItems.find(el => el.classList.contains('search-submit'));
        const closeBtn = wrapperItems.find(el => el.classList.contains('close'));

        if (submitBtn) this._focusTrap.push(submitBtn);
        if (closeBtn) this._focusTrap.push(closeBtn);
    },

    _handleKeydown: function(e) {
        const isTab = e.key === 'Tab' || e.keyCode === 9;
        const isEsc = e.key === 'Escape' || e.keyCode === 27;

        if (isEsc) {
            this._closeSearchBar();
            return;
        }

        if (isTab) {
            /**
             * EXPLICIT INTERCEPTION
             * We stop the event here to prevent the AEM Core Search script 
             * from hiding the results when the user tabs out of the input.
             */
            e.stopImmediatePropagation();
            
            // Re-build the trap to catch dynamic search items (cmp-search__item)
            this._buildFocusTrap();

            const currentIndex = this._focusTrap.indexOf(document.activeElement);

            if (e.shiftKey) { 
                if (currentIndex <= 0) {
                    this._focusTrap[this._focusTrap.length - 1].focus();
                } else {
                    this._focusTrap[currentIndex - 1].focus();
                }
            } else { 
                if (currentIndex === -1 || currentIndex === this._focusTrap.length - 1) {
                    this._focusTrap[0].focus();
                } else {
                    this._focusTrap[currentIndex + 1].focus();
                }
            }

            e.preventDefault();
        }
    },

    _attachFocusTrap: function() {
        this._boundTrap = this._handleKeydown.bind(this);

        /**
         * CAPTURING PHASE (true):
         * We use 'true' to intercept the 'Tab' event during the capturing phase.
         * This is critical because the AEM Core Search script also listens for 'Tab' 
         * to hide results. By capturing it here and using stopImmediatePropagation(),
         * we prevent the Core script from ever seeing the event, keeping our 
         * search results visible during navigation.
         */
        window.addEventListener('keydown', this._boundTrap, true);
    },

    _removeFocusTrap: function() {
        window.removeEventListener('keydown', this._boundTrap, true);
        this._focusTrap = [];
    },

    _openSearchBar: function(e) {
        if (e) e.preventDefault();

        this._lastTrigger = e.currentTarget;
        this._activeWrapper = this._lastTrigger.parentElement;
        this._activeWrapper.classList.add('active');
        
        setTimeout(() => {
            this._activeWrapper.classList.add('on');
            this.topNav.classList.add('search-open');

            this._buildFocusTrap();
            this._searchInput.focus();
            this._attachFocusTrap();
        }, 50);
    },

    _closeSearchBar: function(e) {
        if (e) e.preventDefault();
        const wrapper = this._activeWrapper;

        wrapper.classList.remove('on');
        this.topNav.classList.remove('search-open');
        
        this._removeFocusTrap();

        setTimeout(() => {
            wrapper.classList.remove('active');
            if (this._lastTrigger) this._lastTrigger.focus();
        }, 250);
    }
};


// DOCUMENT READY
$(document).ready(function () {
    // CHECK WIDTH
    toggleNav($(window));
    // ON RESIZE
    $(window).on('resize', function () {
        toggleNav($(this));
    });
    setTimeout(function () { header.init(); }, 500);

    var pageType = $('body').attr('data-pagetype');

    if (pageType === 'recipe' || pageType === 'product') {
        var updateBVRatings = setInterval(function () {
            $('head script[type="application/ld+json"][id="bv-jsonld-bvloader-summary"]').each(function () {
                var jsonLd = JSON.parse($(this).text());
                jsonLd["@id"] = window.location.href;

                var aggregateRating = jsonLd["aggregateRating"];
                $(this).html(JSON.stringify(jsonLd));

                var jsonLdUpdated = $('head script[type="application/ld+json"][id="' + pageType + '-application-ld"]').html();
                var jsonLdUpdatedValue = JSON.parse(jsonLdUpdated)
                jsonLdUpdatedValue.aggregateRating = aggregateRating;

                $('head script[type="application/ld+json"][id="' + pageType + '-application-ld"]').html(JSON.stringify(jsonLdUpdatedValue));
                clearInterval(updateBVRatings);
            });
        }, 300);

        var updateBVReviews = setInterval(function () {
            $('head script[type="application/ld+json"][id="bv-jsonld-reviews-data"]').each(function () {
                var jsonLd = JSON.parse($(this).text());
                jsonLd["@id"] = window.location.href;

                $(this).html(JSON.stringify(jsonLd));
                clearInterval(updateBVReviews);
            });
        }, 300);
    }

    document.querySelector('.mobile-btn').addEventListener('click', (e) => MenuManager.toggle(e));
});

let activeMenuBars = [];

var header = {
    $doc: $(document),
    $sBtn: $('.slide-wrap .search'),
    $cBtn: $('.slide-wrap .close'),
    $wtbBtn: $('.wtb-lightbox-btn'),
    $topNav: $('nav.top-nav'),
    $navWrap: $('nav.top-nav > .nav-wrap'),
    $tapestry: $('nav.top-nav figure.tapestry'),
    $util: $('.utilitynavigation.utility-nav'),
    $mainNav: $('nav.top-nav .main-nav'),
    $mobileCheckbox: $('nav.top-nav input[type="checkbox"]'),
    $dropdowns: $('nav.top-nav .main-nav > div > ul.menu > li > a + input[type="checkbox"] + label + ul.submenu, nav.top-nav .main-nav > div > ul.menu > li > div.right-menu > ul.menu > li > a + input[type="checkbox"] + label + ul.submenu'),
    navBreak: 992,
    navMargin: 50,
    navMarginUtilNav: 130,
    mainnav: ".mainnavigation.main-nav",
    utilityNav: ".utilitynavigation.utility-nav",
    topNav: "nav.top-nav",
    BREAKPOINT: 992,
    isMobile: window.innerWidth < 992,

    init: function() {
        // 1. Initialize the SearchController first
        SearchController.init();

        // 2. Updated click handlers to use the Controller
        header.$sBtn.on('click touch', function(e) {
            SearchController._openSearchBar(e);
        });

        header.$cBtn.on('click touch', function(e) {
            SearchController._closeSearchBar(e);
        });

        header.$mobileCheckbox.on('change', function(e) {
            if ($('nav.top-nav input[type="checkbox"]:checked').length > 1) {

                $(e.currentTarget).closest('ul.first-tier').css('overflow-y', (e.currentTarget.checked) ? 'hidden' : 'auto');
                header.scrollNavToTop($(e.currentTarget).closest('ul.first-tier'));

                header.scrollNavToTop(header.$navWrap);
                setTimeout(function (){
                    header.$util.hide();
                }, 250);
            } else {
                header.$util.show();
            }
        });

        var languagebar = document.getElementById('language-selector');
       
        if(languagebar !== null && languagebar !== undefined) {
            let languageSelector = new Menubar(languagebar);
            languageSelector.init();
        }
        
        header.setMenus();

        $(window).on('resize', function(e) {
            header.resizeCleanup();

            if (this.scrollY <= header.navMargin && $(window).width() >= header.navBreak){
                header.fixNavMargin(header.checkForNavUtilBar());
            }
        });

        setTimeout(function() {
            header.matchDropdownHeight(header.$dropdowns);
            header.resizeCleanup();
        }, 50);

        if (header.$tapestry.length > 0) {
            header.tapestryCheck(header.$topNav);
        }

        window.addEventListener('resize', header.handleResize);
 
        this.setupNavigationCleanup();
    },

    setupNavigationCleanup: () => {
        /**
         * Prevents "Zombie UI" states by destroying the menu before navigation.
         * This ensures that when a user returns via the browser's Back button (BFCache),
         * the navigation is restored to its default closed state.
         */

        const nav = document.querySelector(header.mainnav);
        const utilityNav = document.querySelector(header.utilityNav);

        const cleanup = (event) => {
            if (event.target.closest('a')) {
                header.resetNavigationState(true);
            }
        };

        if (nav) nav.addEventListener('click', cleanup);
        if (utilityNav) utilityNav.addEventListener('click', cleanup);
    },

    setMenus: function() {
        const mainnav = document.querySelector('.main-menu');
        const menuBtn = document.querySelector('.mobile-btn');

        if (!mainnav) return;

        const isMobile = window.innerWidth < 992;
       
        const nav = new Menubar({
            domNode: mainnav.parentElement,
            menuItems: [ ...mainnav.children ].filter(el => !el.classList.contains("logo") && !el.classList.contains("search")),
            menuBtn,
            utilityNav: !isMobile ? [] : [ 
                ...document.querySelector('.utilitynavigation .center-container ul')?.children || [], 
                ...document.querySelector('.utilitynavigation .menu.left-container')?.children || [],
                ...document.querySelector('.utilitynavigation #language-selector')?.children || [] 
            ]
        });

        activeMenuBars.push(nav);
        nav.init();
    },

    resetNavigationState: () => {
        if (header.isMobile) {
            MobileNavStack.clear();
            MenuManager._clearMenu();
        }

        LogoManager.destroy();

        activeMenuBars.forEach(el => {
            el.destroy();
            el = null;
        });

        activeMenuBars = [];
        header.setMenus();
    },

    handleResize: debounce(() => {
        if (!activeMenuBars || !activeMenuBars.length) {
            return;
        }

        const isCurrentWidthMobile = window.innerWidth < header.BREAKPOINT;

        if (isCurrentWidthMobile !== header.isMobile) {
            header.resetNavigationState();
            header.isMobile = isCurrentWidthMobile;
        }
    }),

    scrollNavToTop: function(d) {
        d.animate({
            scrollTop: 0
        }, 50);
    },

    matchDropdownHeight: function(d) {
        if (header.$doc.outerWidth() >= header.navBreak) {
            //   header.$mainNav.find('ul li:not(".search")').fadeOut(100);
            d.each(function(i, el) {
                var hgt = 0,
                    $sub = $(el).find('li > ul'),
                    trgt = $(el).outerHeight();

                for (var c = 0; c < $sub.length; c++) {
                    if ($sub.eq(c).outerHeight() > hgt) {
                        hgt = $sub.eq(c).outerHeight()
                    }
                }

                if (hgt > trgt) {
                    $(el).css({ 'height': hgt + "px" });
                } else {
                    for (var c = 0; c < $sub.length; c++) {
                        $sub.eq(c).css({
                            'height': trgt + "px"
                        })
                    };
                }

                $(el).css('visibility', 'visible');
                $(el).hide();
            });
        } else {
            d.each(function(i, el) {
                $(el).removeAttr('style');
            });
        };
    },
    resizeCleanup: function() {
        header.matchDropdownHeight(header.$dropdowns);
        header.$mainNav.find('.container > ul > li').removeAttr('style');
    },
    fixNavMargin: function(height) {
        var topNavHeight = height ?? header.navMarginUtilNav;
        var xfHeight = header.$topNav.closest('.xf-content-height');

        xfHeight.css('height', 0);
        xfHeight.css('min-height', 0);

        $('body').css('margin-top', topNavHeight);

        var fullNavHeight = $('nav').eq(0).outerHeight();

        $('html').attr('style', `--nav-height:${fullNavHeight}px`);
    },

    tapestryCheck: function(nav) {
        nav.addClass('has-tapestry');
        nav.parent().addClass('margin-tapestry');
    },

    checkDisplayLanguageTooltip: function(screenWidth) {
        var tooltip = $(".cmp-language-dropdown .tooltip");
        var tooltipHeight = tooltip.innerHeight();
        var utilityHeight = $(".utilitynavigation > div > .container").innerHeight();
        var languageHeight =  $(".cmp-language-dropdown").innerHeight();

        if (screenWidth < header.navBreak) {
            if (utilityHeight - languageHeight < tooltipHeight) {
                if (tooltip.hasClass("bottom")) {
                    tooltip.removeClass("bottom");
                    tooltip.addClass("top")
                }
            }
        } else {
            if (tooltip.hasClass("top")) {
                tooltip.addClass("bottom");
                tooltip.removeClass("top")
            }
        }
    },
    convertSpecialCharToSuperscript: function(d) {
        d.each(function(i, el) {
            $(el).html($(el).html()
                .replaceAll('<sup>™</sup>', '™')
                .replaceAll('<sup>®</sup>', '®')
                .replaceAll('<sup>©</sup>', '©')
                .replaceAll('™', '<sup>™</sup>')
                .replaceAll('®', '<sup>®</sup>')
                .replaceAll('©', '<sup>©</sup>'))
        });
    },

    handleWhiskersIcon: function(d) {
        const leftWhiskers = '<span class="whiskers-container--left"><span class="bar1"></span><span class="bar2"></span><span class="bar3"></span></span><span class="whiskers-content">';
        const rightWhiskers = '</span><span class="whiskers-container--right"><span class="bar1"></span><span class="bar2"></span><span class="bar3"></span></span>';
        if ($(d).hasClass('whiskers')) {
            d.each(function(i, el) {
                $(el).html(leftWhiskers + $(el).html().replaceAll(leftWhiskers, "").replaceAll(rightWhiskers, "") + rightWhiskers);
            });
        }
    },

    checkForNavUtilBar: function() {
        var topMargin = header.navMarginUtilNav;

        if ($('body').is("[class*=icecream-]")) {
            topMargin = 60;
        }

        return topMargin;
    }
}


$(window).on('scroll', function () {
    var screenWidth = $(window).width();
    var offsetY = this.scrollY;
    var $parentNav = $('nav.top-nav').parent();

    if (offsetY > header.navMargin && !$parentNav.hasClass('sticky')) {
        $parentNav.addClass('sticky');

        if (screenWidth > header.navBreak) {
            header.$util.slideUp();
            header.fixNavMargin(header.navMargin);
        }
    }

    if (offsetY < header.navMargin) {
        if (screenWidth >= header.navBreak) {
            header.$util.slideDown();
            header.fixNavMargin(header.checkForNavUtilBar());
        }

        $parentNav.removeClass('sticky');
    }
});

$(window).on('load resize', function(){
    var screenWidth = $(this).width();
    var showUtilNav = $('nav.top-nav input[type="checkbox"]:checked') <= 1;

    if (this.scrollY <= header.navMargin && screenWidth >= header.navBreak) {
        header.fixNavMargin(header.checkForNavUtilBar());
        header.$util.slideDown();
    }

    if (this.scrollY > header.navMargin && screenWidth >= header.navBreak) {
        header.fixNavMargin(80);
        header.$util.slideUp();
    }

    header.checkDisplayLanguageTooltip(screenWidth);
    header.convertSpecialCharToSuperscript($(".cmp-text"));
    header.convertSpecialCharToSuperscript($("div.featurecard section, div.featurecard .cmp-text"));
    header.convertSpecialCharToSuperscript($("div.hero-full div.wrap"));
    header.convertSpecialCharToSuperscript($("div.hero-med div.wrap"));
    header.convertSpecialCharToSuperscript($("div.hero-sm div.wrap"));
    header.convertSpecialCharToSuperscript($(".cmp-accordion__header > button.copy-ff"));
    header.handleWhiskersIcon($("span.whiskers"));
    header.handleWhiskersIcon($("span.left-whisker"));

    var rightContainer = $('.utility-nav .right-container, .cmp-language-dropdown');

    if (screenWidth < header.navBreak) {
        header.fixNavMargin(header.navMargin);

        if (showUtilNav) {
            header.$util.slideDown();
        }

        if (rightContainer.parent().is('.utility-right')) {
            rightContainer.unwrap();
        }

        header.$mobileCheckbox.removeAttr('hidden');

        var utilityCenter = $('.utility-nav .center-container');

        if (utilityCenter.innerHeight() == 0) {
            utilityCenter.css('border-bottom', 'none');
        }
    } else {
        if (!rightContainer.parent().is('.utility-right') && $(".xf-web-container").length == 0) {
            rightContainer.wrapAll("<div class='utility-right'></div>");
        }

        header.$mobileCheckbox.attr('hidden',true);
        $('nav.top-nav input[type="checkbox"]:checked').prop('checked',false);
    }
});

const waitForElement = (querySelector, timeout=0) => {
    var startTime = new Date().getTime();

    return new Promise((resolve, reject)=>{
        var timer = setInterval(() => {
            var now = new Date().getTime();

            if (document.querySelector(querySelector)) {
                clearInterval(timer);
                resolve();
            } else if (timeout && now - startTime >= timeout) {
                clearInterval(timer);
                reject();
            }
        }, 100);
    });
}

function debounce(func, timeout = 250) {
    let timer;

    return (...args) => {
        clearTimeout(timer);

        timer = setTimeout(() => {
            func.apply(this, args);
        }, timeout);
    };
}




$(document).ready(function() {
    const currentPage = $('body').attr('data-productpageurl');

    if (!currentPage.includes('quiz')) {
        return;
    }

    // see results page
    const quizValue = localStorage.getItem("ice-cream-quiz");

    if (quizValue) {
        localStorage.removeItem("ice-cream-quiz");
        return;
    }

    // return to quiz main page
    const url = $('body').attr('data-default-result-url');

    if (url) {
        window.location.href = url;
        return;
    }
});
/*
*   This content is licensed according to the W3C Software License at
*   https://www.w3.org/Consortium/Legal/2015/copyright-software-and-document
*
*   Simple accordion pattern example
*/

'use strict';

Array.prototype.slice.call(document.querySelectorAll('.cmp-accordion, .filter-group__accordions dl')).forEach(function (accordion) {
    // Allow for multiple accordion sections to be expanded at the same time
    var allowMultiple = accordion.hasAttribute('data-allow-multiple');
    // Allow for each toggle to both open and close individually
    var allowToggle = (allowMultiple) ? allowMultiple : accordion.hasAttribute('data-allow-toggle');

    // Create the array of toggle elements for the accordion group
    var triggers = Array.prototype.slice.call(accordion.querySelectorAll('dt>button'));
    var panels = Array.prototype.slice.call(accordion.querySelectorAll('dd'));

    accordion.addEventListener('click', function (event) {
        var target = event.target;
        if (target.tagName === "BUTTON") {
            // Check if the current toggle is expanded.
            var isExpanded = target.getAttribute('aria-expanded') == 'true';

            var active = accordion.querySelector('[aria-expanded="true"]');

            // without allowMultiple, close the open accordion
            if (!allowMultiple && active && active !== target) {
                // Set the expanded state on the triggering element
                active.setAttribute('aria-expanded', 'false');
                // Hide the accordion sections, using aria-controls to specify the desired section
                // document.getElementById(active.getAttribute('aria-controls')).setAttribute('hidden', '');
                $('#' + active.getAttribute('aria-controls')).slideUp();

                // When toggling is not allowed, clean up disabled state
                if (!allowToggle) {
                    active.removeAttribute('aria-disabled');
                }
            }

            if (!isExpanded) {
                // Set the expanded state on the triggering element
                target.setAttribute('aria-expanded', 'true');
                // Hide the accordion sections, using aria-controls to specify the desired section
                // document.getElementById(target.getAttribute('aria-controls')).removeAttribute('hidden');
                $('#' + target.getAttribute('aria-controls')).slideDown();

                // If toggling is not allowed, set disabled state on trigger
                if (!allowToggle) {
                    target.setAttribute('aria-disabled', 'true');
                }
            }
            else if (allowToggle && isExpanded) {
                // Set the expanded state on the triggering element
                target.setAttribute('aria-expanded', 'false');
                // Hide the accordion sections, using aria-controls to specify the desired section
                // document.getElementById(target.getAttribute('aria-controls')).setAttribute('hidden', '');
                $('#' + target.getAttribute('aria-controls')).slideUp();
            }

            event.preventDefault();
        }

        var accordions = Array.prototype.slice.call(document.querySelectorAll('dt>button'));
        Array.prototype.forEach.call(accordions, function (item) {
            item.classList.remove('blur-out');
            if (item.getAttribute('aria-expanded') == 'false') {
                item.classList.add('blur-out');
            }
        });
        // Blur out the non-selected item
        var active = 0;
        for (let index = 0; index < accordions.length; index++) {
            if (accordions[index].getAttribute('aria-expanded') == 'false') {
                active++;
            }
        }
        if (active == accordions.length) {
            Array.prototype.forEach.call(accordions, function (item) {
                item.classList.remove('blur-out');
            });
        }
    });

    // Bind keyboard behaviors on the main accordion container
    accordion.addEventListener('keydown', function (event) {
        var target = event.target;
        var key = event.which.toString();
        // 33 = Page Up, 34 = Page Down
        var ctrlModifier = (event.ctrlKey && key.match(/33|34/));

        // Is this coming from an accordion header?
        if (target.tagName === "BUTTON") {
            // Up/ Down arrow and Control + Page Up/ Page Down keyboard operations
            // 38 = Up, 40 = Down
            if (key.match(/38|40/) || ctrlModifier) {
                var index = triggers.indexOf(target);
                var direction = (key.match(/34|40/)) ? 1 : -1;
                var length = triggers.length;
                var newIndex = (index + length + direction) % length;

                triggers[newIndex].focus();

                event.preventDefault();
            }
            else if (key.match(/35|36/)) {
                // 35 = End, 36 = Home keyboard operations
                switch (key) {
                    // Go to first accordion
                    case '36':
                        triggers[0].focus();
                        break;
                    // Go to last accordion
                    case '35':
                        triggers[triggers.length - 1].focus();
                        break;
                }

                event.preventDefault();
            }
        }
        else if (ctrlModifier) {
            // Control + Page Up/ Page Down keyboard operations
            // Catches events that happen inside of panels
            panels.forEach(function (panel, index) {
                if (panel.contains(target)) {
                    triggers[index].focus();

                    event.preventDefault();
                }
            });
        }
    });

    // Minor setup: will set disabled state, via aria-disabled, to an
    // expanded/ active accordion which is not allowed to be toggled close
    if (!allowToggle) {
        // Get the first expanded/ active accordion
        var expanded = accordion.querySelector('[aria-expanded="true"]');

        // If an expanded/ active accordion is found, disable
        if (expanded) {
            expanded.setAttribute('aria-disabled', 'true');
        }
    }

});
$(document).ready(function () {
    $('.container.cmp-section__item').each(function () {
        var container = $(this);
        var columnContainer = container.parent();
        var role = columnContainer.attr('role');
        if (role !== 'list' && container.attr('role') === 'listitem') {
            container.removeAttr('role');
        }
    });
});

/**
 * Owl Carousel v2.3.4
 * Copyright 2013-2018 David Deutsch
 * Licensed under: SEE LICENSE IN https://github.com/OwlCarousel2/OwlCarousel2/blob/master/LICENSE
 */
!function(a,b,c,d){function e(b,c){this.settings=null,this.options=a.extend({},e.Defaults,c),this.$element=a(b),this._handlers={},this._plugins={},this._supress={},this._current=null,this._speed=null,this._coordinates=[],this._breakpoint=null,this._width=null,this._items=[],this._clones=[],this._mergers=[],this._widths=[],this._invalidated={},this._pipe=[],this._drag={time:null,target:null,pointer:null,stage:{start:null,current:null},direction:null},this._states={current:{},tags:{initializing:["busy"],animating:["busy"],dragging:["interacting"]}},a.each(["onResize","onThrottledResize"],a.proxy(function(b,c){this._handlers[c]=a.proxy(this[c],this)},this)),a.each(e.Plugins,a.proxy(function(a,b){this._plugins[a.charAt(0).toLowerCase()+a.slice(1)]=new b(this)},this)),a.each(e.Workers,a.proxy(function(b,c){this._pipe.push({filter:c.filter,run:a.proxy(c.run,this)})},this)),this.setup(),this.initialize()}e.Defaults={items:3,loop:!1,center:!1,rewind:!1,checkVisibility:!0,mouseDrag:!0,touchDrag:!0,pullDrag:!0,freeDrag:!1,margin:0,stagePadding:0,merge:!1,mergeFit:!0,autoWidth:!1,startPosition:0,rtl:!1,smartSpeed:250,fluidSpeed:!1,dragEndSpeed:!1,responsive:{},responsiveRefreshRate:200,responsiveBaseElement:b,fallbackEasing:"swing",slideTransition:"",info:!1,nestedItemSelector:!1,itemElement:"div",stageElement:"div",refreshClass:"owl-refresh",loadedClass:"owl-loaded",loadingClass:"owl-loading",rtlClass:"owl-rtl",responsiveClass:"owl-responsive",dragClass:"owl-drag",itemClass:"owl-item",stageClass:"owl-stage",stageOuterClass:"owl-stage-outer",grabClass:"owl-grab"},e.Width={Default:"default",Inner:"inner",Outer:"outer"},e.Type={Event:"event",State:"state"},e.Plugins={},e.Workers=[{filter:["width","settings"],run:function(){this._width=this.$element.width()}},{filter:["width","items","settings"],run:function(a){a.current=this._items&&this._items[this.relative(this._current)]}},{filter:["items","settings"],run:function(){this.$stage.children(".cloned").remove()}},{filter:["width","items","settings"],run:function(a){var b=this.settings.margin||"",c=!this.settings.autoWidth,d=this.settings.rtl,e={width:"auto","margin-left":d?b:"","margin-right":d?"":b};!c&&this.$stage.children().css(e),a.css=e}},{filter:["width","items","settings"],run:function(a){var b=(this.width()/this.settings.items).toFixed(3)-this.settings.margin,c=null,d=this._items.length,e=!this.settings.autoWidth,f=[];for(a.items={merge:!1,width:b};d--;)c=this._mergers[d],c=this.settings.mergeFit&&Math.min(c,this.settings.items)||c,a.items.merge=c>1||a.items.merge,f[d]=e?b*c:this._items[d].width();this._widths=f}},{filter:["items","settings"],run:function(){var b=[],c=this._items,d=this.settings,e=Math.max(2*d.items,4),f=2*Math.ceil(c.length/2),g=d.loop&&c.length?d.rewind?e:Math.max(e,f):0,h="",i="";for(g/=2;g>0;)b.push(this.normalize(b.length/2,!0)),h+=c[b[b.length-1]][0].outerHTML,b.push(this.normalize(c.length-1-(b.length-1)/2,!0)),i=c[b[b.length-1]][0].outerHTML+i,g-=1;this._clones=b,a(h).addClass("cloned").appendTo(this.$stage),a(i).addClass("cloned").prependTo(this.$stage)}},{filter:["width","items","settings"],run:function(){for(var a=this.settings.rtl?1:-1,b=this._clones.length+this._items.length,c=-1,d=0,e=0,f=[];++c<b;)d=f[c-1]||0,e=this._widths[this.relative(c)]+this.settings.margin,f.push(d+e*a);this._coordinates=f}},{filter:["width","items","settings"],run:function(){var a=this.settings.stagePadding,b=this._coordinates,c={width:Math.ceil(Math.abs(b[b.length-1]))+2*a,"padding-left":a||"","padding-right":a||""};this.$stage.css(c)}},{filter:["width","items","settings"],run:function(a){var b=this._coordinates.length,c=!this.settings.autoWidth,d=this.$stage.children();if(c&&a.items.merge)for(;b--;)a.css.width=this._widths[this.relative(b)],d.eq(b).css(a.css);else c&&(a.css.width=a.items.width,d.css(a.css))}},{filter:["items"],run:function(){this._coordinates.length<1&&this.$stage.removeAttr("style")}},{filter:["width","items","settings"],run:function(a){a.current=a.current?this.$stage.children().index(a.current):0,a.current=Math.max(this.minimum(),Math.min(this.maximum(),a.current)),this.reset(a.current)}},{filter:["position"],run:function(){this.animate(this.coordinates(this._current))}},{filter:["width","position","items","settings"],run:function(){var a,b,c,d,e=this.settings.rtl?1:-1,f=2*this.settings.stagePadding,g=this.coordinates(this.current())+f,h=g+this.width()*e,i=[];for(c=0,d=this._coordinates.length;c<d;c++)a=this._coordinates[c-1]||0,b=Math.abs(this._coordinates[c])+f*e,(this.op(a,"<=",g)&&this.op(a,">",h)||this.op(b,"<",g)&&this.op(b,">",h))&&i.push(c);this.$stage.children(".active").removeClass("active"),this.$stage.children(":eq("+i.join("), :eq(")+")").addClass("active"),this.$stage.children(".center").removeClass("center"),this.settings.center&&this.$stage.children().eq(this.current()).addClass("center")}}],e.prototype.initializeStage=function(){this.$stage=this.$element.find("."+this.settings.stageClass),this.$stage.length||(this.$element.addClass(this.options.loadingClass),this.$stage=a("<"+this.settings.stageElement+">",{class:this.settings.stageClass}).wrap(a("<div/>",{class:this.settings.stageOuterClass})),this.$element.append(this.$stage.parent()))},e.prototype.initializeItems=function(){var b=this.$element.find(".owl-item");if(b.length)return this._items=b.get().map(function(b){return a(b)}),this._mergers=this._items.map(function(){return 1}),void this.refresh();this.replace(this.$element.children().not(this.$stage.parent())),this.isVisible()?this.refresh():this.invalidate("width"),this.$element.removeClass(this.options.loadingClass).addClass(this.options.loadedClass)},e.prototype.initialize=function(){if(this.enter("initializing"),this.trigger("initialize"),this.$element.toggleClass(this.settings.rtlClass,this.settings.rtl),this.settings.autoWidth&&!this.is("pre-loading")){var a,b,c;a=this.$element.find("img"),b=this.settings.nestedItemSelector?"."+this.settings.nestedItemSelector:d,c=this.$element.children(b).width(),a.length&&c<=0&&this.preloadAutoWidthImages(a)}this.initializeStage(),this.initializeItems(),this.registerEventHandlers(),this.leave("initializing"),this.trigger("initialized")},e.prototype.isVisible=function(){return!this.settings.checkVisibility||this.$element.is(":visible")},e.prototype.setup=function(){var b=this.viewport(),c=this.options.responsive,d=-1,e=null;c?(a.each(c,function(a){a<=b&&a>d&&(d=Number(a))}),e=a.extend({},this.options,c[d]),"function"==typeof e.stagePadding&&(e.stagePadding=e.stagePadding()),delete e.responsive,e.responsiveClass&&this.$element.attr("class",this.$element.attr("class").replace(new RegExp("("+this.options.responsiveClass+"-)\\S+\\s","g"),"$1"+d))):e=a.extend({},this.options),this.trigger("change",{property:{name:"settings",value:e}}),this._breakpoint=d,this.settings=e,this.invalidate("settings"),this.trigger("changed",{property:{name:"settings",value:this.settings}})},e.prototype.optionsLogic=function(){this.settings.autoWidth&&(this.settings.stagePadding=!1,this.settings.merge=!1)},e.prototype.prepare=function(b){var c=this.trigger("prepare",{content:b});return c.data||(c.data=a("<"+this.settings.itemElement+"/>").addClass(this.options.itemClass).append(b)),this.trigger("prepared",{content:c.data}),c.data},e.prototype.update=function(){for(var b=0,c=this._pipe.length,d=a.proxy(function(a){return this[a]},this._invalidated),e={};b<c;)(this._invalidated.all||a.grep(this._pipe[b].filter,d).length>0)&&this._pipe[b].run(e),b++;this._invalidated={},!this.is("valid")&&this.enter("valid")},e.prototype.width=function(a){switch(a=a||e.Width.Default){case e.Width.Inner:case e.Width.Outer:return this._width;default:return this._width-2*this.settings.stagePadding+this.settings.margin}},e.prototype.refresh=function(){this.enter("refreshing"),this.trigger("refresh"),this.setup(),this.optionsLogic(),this.$element.addClass(this.options.refreshClass),this.update(),this.$element.removeClass(this.options.refreshClass),this.leave("refreshing"),this.trigger("refreshed")},e.prototype.onThrottledResize=function(){b.clearTimeout(this.resizeTimer),this.resizeTimer=b.setTimeout(this._handlers.onResize,this.settings.responsiveRefreshRate)},e.prototype.onResize=function(){return!!this._items.length&&(this._width!==this.$element.width()&&(!!this.isVisible()&&(this.enter("resizing"),this.trigger("resize").isDefaultPrevented()?(this.leave("resizing"),!1):(this.invalidate("width"),this.refresh(),this.leave("resizing"),void this.trigger("resized")))))},e.prototype.registerEventHandlers=function(){a.support.transition&&this.$stage.on(a.support.transition.end+".owl.core",a.proxy(this.onTransitionEnd,this)),!1!==this.settings.responsive&&this.on(b,"resize",this._handlers.onThrottledResize),this.settings.mouseDrag&&(this.$element.addClass(this.options.dragClass),this.$stage.on("mousedown.owl.core",a.proxy(this.onDragStart,this)),this.$stage.on("dragstart.owl.core selectstart.owl.core",function(){return!1})),this.settings.touchDrag&&(this.$stage.on("touchstart.owl.core",a.proxy(this.onDragStart,this)),this.$stage.on("touchcancel.owl.core",a.proxy(this.onDragEnd,this)))},e.prototype.onDragStart=function(b){var d=null;3!==b.which&&(a.support.transform?(d=this.$stage.css("transform").replace(/.*\(|\)| /g,"").split(","),d={x:d[16===d.length?12:4],y:d[16===d.length?13:5]}):(d=this.$stage.position(),d={x:this.settings.rtl?d.left+this.$stage.width()-this.width()+this.settings.margin:d.left,y:d.top}),this.is("animating")&&(a.support.transform?this.animate(d.x):this.$stage.stop(),this.invalidate("position")),this.$element.toggleClass(this.options.grabClass,"mousedown"===b.type),this.speed(0),this._drag.time=(new Date).getTime(),this._drag.target=a(b.target),this._drag.stage.start=d,this._drag.stage.current=d,this._drag.pointer=this.pointer(b),a(c).on("mouseup.owl.core touchend.owl.core",a.proxy(this.onDragEnd,this)),a(c).one("mousemove.owl.core touchmove.owl.core",a.proxy(function(b){var d=this.difference(this._drag.pointer,this.pointer(b));a(c).on("mousemove.owl.core touchmove.owl.core",a.proxy(this.onDragMove,this)),Math.abs(d.x)<Math.abs(d.y)&&this.is("valid")||(b.preventDefault(),this.enter("dragging"),this.trigger("drag"))},this)))},e.prototype.onDragMove=function(a){var b=null,c=null,d=null,e=this.difference(this._drag.pointer,this.pointer(a)),f=this.difference(this._drag.stage.start,e);this.is("dragging")&&(a.preventDefault(),this.settings.loop?(b=this.coordinates(this.minimum()),c=this.coordinates(this.maximum()+1)-b,f.x=((f.x-b)%c+c)%c+b):(b=this.settings.rtl?this.coordinates(this.maximum()):this.coordinates(this.minimum()),c=this.settings.rtl?this.coordinates(this.minimum()):this.coordinates(this.maximum()),d=this.settings.pullDrag?-1*e.x/5:0,f.x=Math.max(Math.min(f.x,b+d),c+d)),this._drag.stage.current=f,this.animate(f.x))},e.prototype.onDragEnd=function(b){var d=this.difference(this._drag.pointer,this.pointer(b)),e=this._drag.stage.current,f=d.x>0^this.settings.rtl?"left":"right";a(c).off(".owl.core"),this.$element.removeClass(this.options.grabClass),(0!==d.x&&this.is("dragging")||!this.is("valid"))&&(this.speed(this.settings.dragEndSpeed||this.settings.smartSpeed),this.current(this.closest(e.x,0!==d.x?f:this._drag.direction)),this.invalidate("position"),this.update(),this._drag.direction=f,(Math.abs(d.x)>3||(new Date).getTime()-this._drag.time>300)&&this._drag.target.one("click.owl.core",function(){return!1})),this.is("dragging")&&(this.leave("dragging"),this.trigger("dragged"))},e.prototype.closest=function(b,c){var e=-1,f=30,g=this.width(),h=this.coordinates();return this.settings.freeDrag||a.each(h,a.proxy(function(a,i){return"left"===c&&b>i-f&&b<i+f?e=a:"right"===c&&b>i-g-f&&b<i-g+f?e=a+1:this.op(b,"<",i)&&this.op(b,">",h[a+1]!==d?h[a+1]:i-g)&&(e="left"===c?a+1:a),-1===e},this)),this.settings.loop||(this.op(b,">",h[this.minimum()])?e=b=this.minimum():this.op(b,"<",h[this.maximum()])&&(e=b=this.maximum())),e},e.prototype.animate=function(b){var c=this.speed()>0;this.is("animating")&&this.onTransitionEnd(),c&&(this.enter("animating"),this.trigger("translate")),a.support.transform3d&&a.support.transition?this.$stage.css({transform:"translate3d("+b+"px,0px,0px)",transition:this.speed()/1e3+"s"+(this.settings.slideTransition?" "+this.settings.slideTransition:"")}):c?this.$stage.animate({left:b+"px"},this.speed(),this.settings.fallbackEasing,a.proxy(this.onTransitionEnd,this)):this.$stage.css({left:b+"px"})},e.prototype.is=function(a){return this._states.current[a]&&this._states.current[a]>0},e.prototype.current=function(a){if(a===d)return this._current;if(0===this._items.length)return d;if(a=this.normalize(a),this._current!==a){var b=this.trigger("change",{property:{name:"position",value:a}});b.data!==d&&(a=this.normalize(b.data)),this._current=a,this.invalidate("position"),this.trigger("changed",{property:{name:"position",value:this._current}})}return this._current},e.prototype.invalidate=function(b){return"string"===a.type(b)&&(this._invalidated[b]=!0,this.is("valid")&&this.leave("valid")),a.map(this._invalidated,function(a,b){return b})},e.prototype.reset=function(a){(a=this.normalize(a))!==d&&(this._speed=0,this._current=a,this.suppress(["translate","translated"]),this.animate(this.coordinates(a)),this.release(["translate","translated"]))},e.prototype.normalize=function(a,b){var c=this._items.length,e=b?0:this._clones.length;return!this.isNumeric(a)||c<1?a=d:(a<0||a>=c+e)&&(a=((a-e/2)%c+c)%c+e/2),a},e.prototype.relative=function(a){return a-=this._clones.length/2,this.normalize(a,!0)},e.prototype.maximum=function(a){var b,c,d,e=this.settings,f=this._coordinates.length;if(e.loop)f=this._clones.length/2+this._items.length-1;else if(e.autoWidth||e.merge){if(b=this._items.length)for(c=this._items[--b].width(),d=this.$element.width();b--&&!((c+=this._items[b].width()+this.settings.margin)>d););f=b+1}else f=e.center?this._items.length-1:this._items.length-e.items;return a&&(f-=this._clones.length/2),Math.max(f,0)},e.prototype.minimum=function(a){return a?0:this._clones.length/2},e.prototype.items=function(a){return a===d?this._items.slice():(a=this.normalize(a,!0),this._items[a])},e.prototype.mergers=function(a){return a===d?this._mergers.slice():(a=this.normalize(a,!0),this._mergers[a])},e.prototype.clones=function(b){var c=this._clones.length/2,e=c+this._items.length,f=function(a){return a%2==0?e+a/2:c-(a+1)/2};return b===d?a.map(this._clones,function(a,b){return f(b)}):a.map(this._clones,function(a,c){return a===b?f(c):null})},e.prototype.speed=function(a){return a!==d&&(this._speed=a),this._speed},e.prototype.coordinates=function(b){var c,e=1,f=b-1;return b===d?a.map(this._coordinates,a.proxy(function(a,b){return this.coordinates(b)},this)):(this.settings.center?(this.settings.rtl&&(e=-1,f=b+1),c=this._coordinates[b],c+=(this.width()-c+(this._coordinates[f]||0))/2*e):c=this._coordinates[f]||0,c=Math.ceil(c))},e.prototype.duration=function(a,b,c){return 0===c?0:Math.min(Math.max(Math.abs(b-a),1),6)*Math.abs(c||this.settings.smartSpeed)},e.prototype.to=function(a,b){var c=this.current(),d=null,e=a-this.relative(c),f=(e>0)-(e<0),g=this._items.length,h=this.minimum(),i=this.maximum();this.settings.loop?(!this.settings.rewind&&Math.abs(e)>g/2&&(e+=-1*f*g),a=c+e,(d=((a-h)%g+g)%g+h)!==a&&d-e<=i&&d-e>0&&(c=d-e,a=d,this.reset(c))):this.settings.rewind?(i+=1,a=(a%i+i)%i):a=Math.max(h,Math.min(i,a)),this.speed(this.duration(c,a,b)),this.current(a),this.isVisible()&&this.update()},e.prototype.next=function(a){a=a||!1,this.to(this.relative(this.current())+1,a)},e.prototype.prev=function(a){a=a||!1,this.to(this.relative(this.current())-1,a)},e.prototype.onTransitionEnd=function(a){if(a!==d&&(a.stopPropagation(),(a.target||a.srcElement||a.originalTarget)!==this.$stage.get(0)))return!1;this.leave("animating"),this.trigger("translated")},e.prototype.viewport=function(){var d;return this.options.responsiveBaseElement!==b?d=a(this.options.responsiveBaseElement).width():b.innerWidth?d=b.innerWidth:c.documentElement&&c.documentElement.clientWidth?d=c.documentElement.clientWidth:console.warn("Can not detect viewport width."),d},e.prototype.replace=function(b){this.$stage.empty(),this._items=[],b&&(b=b instanceof jQuery?b:a(b)),this.settings.nestedItemSelector&&(b=b.find("."+this.settings.nestedItemSelector)),b.filter(function(){return 1===this.nodeType}).each(a.proxy(function(a,b){b=this.prepare(b),this.$stage.append(b),this._items.push(b),this._mergers.push(1*b.find("[data-merge]").addBack("[data-merge]").attr("data-merge")||1)},this)),this.reset(this.isNumeric(this.settings.startPosition)?this.settings.startPosition:0),this.invalidate("items")},e.prototype.add=function(b,c){var e=this.relative(this._current);c=c===d?this._items.length:this.normalize(c,!0),b=b instanceof jQuery?b:a(b),this.trigger("add",{content:b,position:c}),b=this.prepare(b),0===this._items.length||c===this._items.length?(0===this._items.length&&this.$stage.append(b),0!==this._items.length&&this._items[c-1].after(b),this._items.push(b),this._mergers.push(1*b.find("[data-merge]").addBack("[data-merge]").attr("data-merge")||1)):(this._items[c].before(b),this._items.splice(c,0,b),this._mergers.splice(c,0,1*b.find("[data-merge]").addBack("[data-merge]").attr("data-merge")||1)),this._items[e]&&this.reset(this._items[e].index()),this.invalidate("items"),this.trigger("added",{content:b,position:c})},e.prototype.remove=function(a){(a=this.normalize(a,!0))!==d&&(this.trigger("remove",{content:this._items[a],position:a}),this._items[a].remove(),this._items.splice(a,1),this._mergers.splice(a,1),this.invalidate("items"),this.trigger("removed",{content:null,position:a}))},e.prototype.preloadAutoWidthImages=function(b){b.each(a.proxy(function(b,c){this.enter("pre-loading"),c=a(c),a(new Image).one("load",a.proxy(function(a){c.attr("src",a.target.src),c.css("opacity",1),this.leave("pre-loading"),!this.is("pre-loading")&&!this.is("initializing")&&this.refresh()},this)).attr("src",c.attr("src")||c.attr("data-src")||c.attr("data-src-retina"))},this))},e.prototype.destroy=function(){this.$element.off(".owl.core"),this.$stage.off(".owl.core"),a(c).off(".owl.core"),!1!==this.settings.responsive&&(b.clearTimeout(this.resizeTimer),this.off(b,"resize",this._handlers.onThrottledResize));for(var d in this._plugins)this._plugins[d].destroy();this.$stage.children(".cloned").remove(),this.$stage.unwrap(),this.$stage.children().contents().unwrap(),this.$stage.children().unwrap(),this.$stage.remove(),this.$element.removeClass(this.options.refreshClass).removeClass(this.options.loadingClass).removeClass(this.options.loadedClass).removeClass(this.options.rtlClass).removeClass(this.options.dragClass).removeClass(this.options.grabClass).attr("class",this.$element.attr("class").replace(new RegExp(this.options.responsiveClass+"-\\S+\\s","g"),"")).removeData("owl.carousel")},e.prototype.op=function(a,b,c){var d=this.settings.rtl;switch(b){case"<":return d?a>c:a<c;case">":return d?a<c:a>c;case">=":return d?a<=c:a>=c;case"<=":return d?a>=c:a<=c}},e.prototype.on=function(a,b,c,d){a.addEventListener?a.addEventListener(b,c,d):a.attachEvent&&a.attachEvent("on"+b,c)},e.prototype.off=function(a,b,c,d){a.removeEventListener?a.removeEventListener(b,c,d):a.detachEvent&&a.detachEvent("on"+b,c)},e.prototype.trigger=function(b,c,d,f,g){var h={item:{count:this._items.length,index:this.current()}},i=a.camelCase(a.grep(["on",b,d],function(a){return a}).join("-").toLowerCase()),j=a.Event([b,"owl",d||"carousel"].join(".").toLowerCase(),a.extend({relatedTarget:this},h,c));return this._supress[b]||(a.each(this._plugins,function(a,b){b.onTrigger&&b.onTrigger(j)}),this.register({type:e.Type.Event,name:b}),this.$element.trigger(j),this.settings&&"function"==typeof this.settings[i]&&this.settings[i].call(this,j)),j},e.prototype.enter=function(b){a.each([b].concat(this._states.tags[b]||[]),a.proxy(function(a,b){this._states.current[b]===d&&(this._states.current[b]=0),this._states.current[b]++},this))},e.prototype.leave=function(b){a.each([b].concat(this._states.tags[b]||[]),a.proxy(function(a,b){this._states.current[b]--},this))},e.prototype.register=function(b){if(b.type===e.Type.Event){if(a.event.special[b.name]||(a.event.special[b.name]={}),!a.event.special[b.name].owl){var c=a.event.special[b.name]._default;a.event.special[b.name]._default=function(a){return!c||!c.apply||a.namespace&&-1!==a.namespace.indexOf("owl")?a.namespace&&a.namespace.indexOf("owl")>-1:c.apply(this,arguments)},a.event.special[b.name].owl=!0}}else b.type===e.Type.State&&(this._states.tags[b.name]?this._states.tags[b.name]=this._states.tags[b.name].concat(b.tags):this._states.tags[b.name]=b.tags,this._states.tags[b.name]=a.grep(this._states.tags[b.name],a.proxy(function(c,d){return a.inArray(c,this._states.tags[b.name])===d},this)))},e.prototype.suppress=function(b){a.each(b,a.proxy(function(a,b){this._supress[b]=!0},this))},e.prototype.release=function(b){a.each(b,a.proxy(function(a,b){delete this._supress[b]},this))},e.prototype.pointer=function(a){var c={x:null,y:null};return a=a.originalEvent||a||b.event,a=a.touches&&a.touches.length?a.touches[0]:a.changedTouches&&a.changedTouches.length?a.changedTouches[0]:a,a.pageX?(c.x=a.pageX,c.y=a.pageY):(c.x=a.clientX,c.y=a.clientY),c},e.prototype.isNumeric=function(a){return!isNaN(parseFloat(a))},e.prototype.difference=function(a,b){return{x:a.x-b.x,y:a.y-b.y}},a.fn.owlCarousel=function(b){var c=Array.prototype.slice.call(arguments,1);return this.each(function(){var d=a(this),f=d.data("owl.carousel");f||(f=new e(this,"object"==typeof b&&b),d.data("owl.carousel",f),a.each(["next","prev","to","destroy","refresh","replace","add","remove"],function(b,c){f.register({type:e.Type.Event,name:c}),f.$element.on(c+".owl.carousel.core",a.proxy(function(a){a.namespace&&a.relatedTarget!==this&&(this.suppress([c]),f[c].apply(this,[].slice.call(arguments,1)),this.release([c]))},f))})),"string"==typeof b&&"_"!==b.charAt(0)&&f[b].apply(f,c)})},a.fn.owlCarousel.Constructor=e}(window.Zepto||window.jQuery,window,document),function(a,b,c,d){var e=function(b){this._core=b,this._interval=null,this._visible=null,this._handlers={"initialized.owl.carousel":a.proxy(function(a){a.namespace&&this._core.settings.autoRefresh&&this.watch()},this)},this._core.options=a.extend({},e.Defaults,this._core.options),this._core.$element.on(this._handlers)};e.Defaults={autoRefresh:!0,autoRefreshInterval:500},e.prototype.watch=function(){this._interval||(this._visible=this._core.isVisible(),this._interval=b.setInterval(a.proxy(this.refresh,this),this._core.settings.autoRefreshInterval))},e.prototype.refresh=function(){this._core.isVisible()!==this._visible&&(this._visible=!this._visible,this._core.$element.toggleClass("owl-hidden",!this._visible),this._visible&&this._core.invalidate("width")&&this._core.refresh())},e.prototype.destroy=function(){var a,c;b.clearInterval(this._interval);for(a in this._handlers)this._core.$element.off(a,this._handlers[a]);for(c in Object.getOwnPropertyNames(this))"function"!=typeof this[c]&&(this[c]=null)},a.fn.owlCarousel.Constructor.Plugins.AutoRefresh=e}(window.Zepto||window.jQuery,window,document),function(a,b,c,d){var e=function(b){this._core=b,this._loaded=[],this._handlers={"initialized.owl.carousel change.owl.carousel resized.owl.carousel":a.proxy(function(b){if(b.namespace&&this._core.settings&&this._core.settings.lazyLoad&&(b.property&&"position"==b.property.name||"initialized"==b.type)){var c=this._core.settings,e=c.center&&Math.ceil(c.items/2)||c.items,f=c.center&&-1*e||0,g=(b.property&&b.property.value!==d?b.property.value:this._core.current())+f,h=this._core.clones().length,i=a.proxy(function(a,b){this.load(b)},this);for(c.lazyLoadEager>0&&(e+=c.lazyLoadEager,c.loop&&(g-=c.lazyLoadEager,e++));f++<e;)this.load(h/2+this._core.relative(g)),h&&a.each(this._core.clones(this._core.relative(g)),i),g++}},this)},this._core.options=a.extend({},e.Defaults,this._core.options),this._core.$element.on(this._handlers)};e.Defaults={lazyLoad:!1,lazyLoadEager:0},e.prototype.load=function(c){var d=this._core.$stage.children().eq(c),e=d&&d.find(".owl-lazy");!e||a.inArray(d.get(0),this._loaded)>-1||(e.each(a.proxy(function(c,d){var e,f=a(d),g=b.devicePixelRatio>1&&f.attr("data-src-retina")||f.attr("data-src")||f.attr("data-srcset");this._core.trigger("load",{element:f,url:g},"lazy"),f.is("img")?f.one("load.owl.lazy",a.proxy(function(){f.css("opacity",1),this._core.trigger("loaded",{element:f,url:g},"lazy")},this)).attr("src",g):f.is("source")?f.one("load.owl.lazy",a.proxy(function(){this._core.trigger("loaded",{element:f,url:g},"lazy")},this)).attr("srcset",g):(e=new Image,e.onload=a.proxy(function(){f.css({"background-image":'url("'+g+'")',opacity:"1"}),this._core.trigger("loaded",{element:f,url:g},"lazy")},this),e.src=g)},this)),this._loaded.push(d.get(0)))},e.prototype.destroy=function(){var a,b;for(a in this.handlers)this._core.$element.off(a,this.handlers[a]);for(b in Object.getOwnPropertyNames(this))"function"!=typeof this[b]&&(this[b]=null)},a.fn.owlCarousel.Constructor.Plugins.Lazy=e}(window.Zepto||window.jQuery,window,document),function(a,b,c,d){var e=function(c){this._core=c,this._previousHeight=null,this._handlers={"initialized.owl.carousel refreshed.owl.carousel":a.proxy(function(a){a.namespace&&this._core.settings.autoHeight&&this.update()},this),"changed.owl.carousel":a.proxy(function(a){a.namespace&&this._core.settings.autoHeight&&"position"===a.property.name&&this.update()},this),"loaded.owl.lazy":a.proxy(function(a){a.namespace&&this._core.settings.autoHeight&&a.element.closest("."+this._core.settings.itemClass).index()===this._core.current()&&this.update()},this)},this._core.options=a.extend({},e.Defaults,this._core.options),this._core.$element.on(this._handlers),this._intervalId=null;var d=this;a(b).on("load",function(){d._core.settings.autoHeight&&d.update()}),a(b).resize(function(){d._core.settings.autoHeight&&(null!=d._intervalId&&clearTimeout(d._intervalId),d._intervalId=setTimeout(function(){d.update()},250))})};e.Defaults={autoHeight:!1,autoHeightClass:"owl-height"},e.prototype.update=function(){var b=this._core._current,c=b+this._core.settings.items,d=this._core.settings.lazyLoad,e=this._core.$stage.children().toArray().slice(b,c),f=[],g=0;a.each(e,function(b,c){f.push(a(c).height())}),g=Math.max.apply(null,f),g<=1&&d&&this._previousHeight&&(g=this._previousHeight),this._previousHeight=g,this._core.$stage.parent().height(g).addClass(this._core.settings.autoHeightClass)},e.prototype.destroy=function(){var a,b;for(a in this._handlers)this._core.$element.off(a,this._handlers[a]);for(b in Object.getOwnPropertyNames(this))"function"!=typeof this[b]&&(this[b]=null)},a.fn.owlCarousel.Constructor.Plugins.AutoHeight=e}(window.Zepto||window.jQuery,window,document),function(a,b,c,d){var e=function(b){this._core=b,this._videos={},this._playing=null,this._handlers={"initialized.owl.carousel":a.proxy(function(a){a.namespace&&this._core.register({type:"state",name:"playing",tags:["interacting"]})},this),"resize.owl.carousel":a.proxy(function(a){a.namespace&&this._core.settings.video&&this.isInFullScreen()&&a.preventDefault()},this),"refreshed.owl.carousel":a.proxy(function(a){a.namespace&&this._core.is("resizing")&&this._core.$stage.find(".cloned .owl-video-frame").remove()},this),"changed.owl.carousel":a.proxy(function(a){a.namespace&&"position"===a.property.name&&this._playing&&this.stop()},this),"prepared.owl.carousel":a.proxy(function(b){if(b.namespace){var c=a(b.content).find(".owl-video");c.length&&(c.css("display","none"),this.fetch(c,a(b.content)))}},this)},this._core.options=a.extend({},e.Defaults,this._core.options),this._core.$element.on(this._handlers),this._core.$element.on("click.owl.video",".owl-video-play-icon",a.proxy(function(a){this.play(a)},this))};e.Defaults={video:!1,videoHeight:!1,videoWidth:!1},e.prototype.fetch=function(a,b){var c=function(){return a.attr("data-vimeo-id")?"vimeo":a.attr("data-vzaar-id")?"vzaar":"youtube"}(),d=a.attr("data-vimeo-id")||a.attr("data-youtube-id")||a.attr("data-vzaar-id"),e=a.attr("data-width")||this._core.settings.videoWidth,f=a.attr("data-height")||this._core.settings.videoHeight,g=a.attr("href");if(!g)throw new Error("Missing video URL.");if(d=g.match(/(http:|https:|)\/\/(player.|www.|app.)?(vimeo\.com|youtu(be\.com|\.be|be\.googleapis\.com|be\-nocookie\.com)|vzaar\.com)\/(video\/|videos\/|embed\/|channels\/.+\/|groups\/.+\/|watch\?v=|v\/)?([A-Za-z0-9._%-]*)(\&\S+)?/),d[3].indexOf("youtu")>-1)c="youtube";else if(d[3].indexOf("vimeo")>-1)c="vimeo";else{if(!(d[3].indexOf("vzaar")>-1))throw new Error("Video URL not supported.");c="vzaar"}d=d[6],this._videos[g]={type:c,id:d,width:e,height:f},b.attr("data-video",g),this.thumbnail(a,this._videos[g])},e.prototype.thumbnail=function(b,c){var d,e,f,g=c.width&&c.height?"width:"+c.width+"px;height:"+c.height+"px;":"",h=b.find("img"),i="src",j="",k=this._core.settings,l=function(c){e='<div class="owl-video-play-icon"></div>',d=k.lazyLoad?a("<div/>",{class:"owl-video-tn "+j,srcType:c}):a("<div/>",{class:"owl-video-tn",style:"opacity:1;background-image:url("+c+")"}),b.after(d),b.after(e)};if(b.wrap(a("<div/>",{class:"owl-video-wrapper",style:g})),this._core.settings.lazyLoad&&(i="data-src",j="owl-lazy"),h.length)return l(h.attr(i)),h.remove(),!1;"youtube"===c.type?(f="//img.youtube.com/vi/"+c.id+"/hqdefault.jpg",l(f)):"vimeo"===c.type?a.ajax({type:"GET",url:"//vimeo.com/api/v2/video/"+c.id+".json",jsonp:"callback",dataType:"jsonp",success:function(a){f=a[0].thumbnail_large,l(f)}}):"vzaar"===c.type&&a.ajax({type:"GET",url:"//vzaar.com/api/videos/"+c.id+".json",jsonp:"callback",dataType:"jsonp",success:function(a){f=a.framegrab_url,l(f)}})},e.prototype.stop=function(){this._core.trigger("stop",null,"video"),this._playing.find(".owl-video-frame").remove(),this._playing.removeClass("owl-video-playing"),this._playing=null,this._core.leave("playing"),this._core.trigger("stopped",null,"video")},e.prototype.play=function(b){var c,d=a(b.target),e=d.closest("."+this._core.settings.itemClass),f=this._videos[e.attr("data-video")],g=f.width||"100%",h=f.height||this._core.$stage.height();this._playing||(this._core.enter("playing"),this._core.trigger("play",null,"video"),e=this._core.items(this._core.relative(e.index())),this._core.reset(e.index()),c=a('<iframe frameborder="0" allowfullscreen mozallowfullscreen webkitAllowFullScreen ></iframe>'),c.attr("height",h),c.attr("width",g),"youtube"===f.type?c.attr("src","//www.youtube.com/embed/"+f.id+"?autoplay=1&rel=0&v="+f.id):"vimeo"===f.type?c.attr("src","//player.vimeo.com/video/"+f.id+"?autoplay=1"):"vzaar"===f.type&&c.attr("src","//view.vzaar.com/"+f.id+"/player?autoplay=true"),a(c).wrap('<div class="owl-video-frame" />').insertAfter(e.find(".owl-video")),this._playing=e.addClass("owl-video-playing"))},e.prototype.isInFullScreen=function(){var b=c.fullscreenElement||c.mozFullScreenElement||c.webkitFullscreenElement;return b&&a(b).parent().hasClass("owl-video-frame")},e.prototype.destroy=function(){var a,b;this._core.$element.off("click.owl.video");for(a in this._handlers)this._core.$element.off(a,this._handlers[a]);for(b in Object.getOwnPropertyNames(this))"function"!=typeof this[b]&&(this[b]=null)},a.fn.owlCarousel.Constructor.Plugins.Video=e}(window.Zepto||window.jQuery,window,document),function(a,b,c,d){var e=function(b){this.core=b,this.core.options=a.extend({},e.Defaults,this.core.options),this.swapping=!0,this.previous=d,this.next=d,this.handlers={"change.owl.carousel":a.proxy(function(a){a.namespace&&"position"==a.property.name&&(this.previous=this.core.current(),this.next=a.property.value)},this),"drag.owl.carousel dragged.owl.carousel translated.owl.carousel":a.proxy(function(a){a.namespace&&(this.swapping="translated"==a.type)},this),"translate.owl.carousel":a.proxy(function(a){a.namespace&&this.swapping&&(this.core.options.animateOut||this.core.options.animateIn)&&this.swap()},this)},this.core.$element.on(this.handlers)};e.Defaults={animateOut:!1,
    animateIn:!1},e.prototype.swap=function(){if(1===this.core.settings.items&&a.support.animation&&a.support.transition){this.core.speed(0);var b,c=a.proxy(this.clear,this),d=this.core.$stage.children().eq(this.previous),e=this.core.$stage.children().eq(this.next),f=this.core.settings.animateIn,g=this.core.settings.animateOut;this.core.current()!==this.previous&&(g&&(b=this.core.coordinates(this.previous)-this.core.coordinates(this.next),d.one(a.support.animation.end,c).css({left:b+"px"}).addClass("animated owl-animated-out").addClass(g)),f&&e.one(a.support.animation.end,c).addClass("animated owl-animated-in").addClass(f))}},e.prototype.clear=function(b){a(b.target).css({left:""}).removeClass("animated owl-animated-out owl-animated-in").removeClass(this.core.settings.animateIn).removeClass(this.core.settings.animateOut),this.core.onTransitionEnd()},e.prototype.destroy=function(){var a,b;for(a in this.handlers)this.core.$element.off(a,this.handlers[a]);for(b in Object.getOwnPropertyNames(this))"function"!=typeof this[b]&&(this[b]=null)},a.fn.owlCarousel.Constructor.Plugins.Animate=e}(window.Zepto||window.jQuery,window,document),function(a,b,c,d){var e=function(b){this._core=b,this._call=null,this._time=0,this._timeout=0,this._paused=!0,this._handlers={"changed.owl.carousel":a.proxy(function(a){a.namespace&&"settings"===a.property.name?this._core.settings.autoplay?this.play():this.stop():a.namespace&&"position"===a.property.name&&this._paused&&(this._time=0)},this),"initialized.owl.carousel":a.proxy(function(a){a.namespace&&this._core.settings.autoplay&&this.play()},this),"play.owl.autoplay":a.proxy(function(a,b,c){a.namespace&&this.play(b,c)},this),"stop.owl.autoplay":a.proxy(function(a){a.namespace&&this.stop()},this),"mouseover.owl.autoplay":a.proxy(function(){this._core.settings.autoplayHoverPause&&this._core.is("rotating")&&this.pause()},this),"mouseleave.owl.autoplay":a.proxy(function(){this._core.settings.autoplayHoverPause&&this._core.is("rotating")&&this.play()},this),"touchstart.owl.core":a.proxy(function(){this._core.settings.autoplayHoverPause&&this._core.is("rotating")&&this.pause()},this),"touchend.owl.core":a.proxy(function(){this._core.settings.autoplayHoverPause&&this.play()},this)},this._core.$element.on(this._handlers),this._core.options=a.extend({},e.Defaults,this._core.options)};e.Defaults={autoplay:!1,autoplayTimeout:5e3,autoplayHoverPause:!1,autoplaySpeed:!1},e.prototype._next=function(d){this._call=b.setTimeout(a.proxy(this._next,this,d),this._timeout*(Math.round(this.read()/this._timeout)+1)-this.read()),this._core.is("interacting")||c.hidden||this._core.next(d||this._core.settings.autoplaySpeed)},e.prototype.read=function(){return(new Date).getTime()-this._time},e.prototype.play=function(c,d){var e;this._core.is("rotating")||this._core.enter("rotating"),c=c||this._core.settings.autoplayTimeout,e=Math.min(this._time%(this._timeout||c),c),this._paused?(this._time=this.read(),this._paused=!1):b.clearTimeout(this._call),this._time+=this.read()%c-e,this._timeout=c,this._call=b.setTimeout(a.proxy(this._next,this,d),c-e)},e.prototype.stop=function(){this._core.is("rotating")&&(this._time=0,this._paused=!0,b.clearTimeout(this._call),this._core.leave("rotating"))},e.prototype.pause=function(){this._core.is("rotating")&&!this._paused&&(this._time=this.read(),this._paused=!0,b.clearTimeout(this._call))},e.prototype.destroy=function(){var a,b;this.stop();for(a in this._handlers)this._core.$element.off(a,this._handlers[a]);for(b in Object.getOwnPropertyNames(this))"function"!=typeof this[b]&&(this[b]=null)},a.fn.owlCarousel.Constructor.Plugins.autoplay=e}(window.Zepto||window.jQuery,window,document),function(a,b,c,d){"use strict";var e=function(b){this._core=b,this._initialized=!1,this._pages=[],this._controls={},this._templates=[],this.$element=this._core.$element,this._overrides={next:this._core.next,prev:this._core.prev,to:this._core.to},this._handlers={"prepared.owl.carousel":a.proxy(function(b){b.namespace&&this._core.settings.dotsData&&this._templates.push('<div class="'+this._core.settings.dotClass+'">'+a(b.content).find("[data-dot]").addBack("[data-dot]").attr("data-dot")+"</div>")},this),"added.owl.carousel":a.proxy(function(a){a.namespace&&this._core.settings.dotsData&&this._templates.splice(a.position,0,this._templates.pop())},this),"remove.owl.carousel":a.proxy(function(a){a.namespace&&this._core.settings.dotsData&&this._templates.splice(a.position,1)},this),"changed.owl.carousel":a.proxy(function(a){a.namespace&&"position"==a.property.name&&this.draw()},this),"initialized.owl.carousel":a.proxy(function(a){a.namespace&&!this._initialized&&(this._core.trigger("initialize",null,"navigation"),this.initialize(),this.update(),this.draw(),this._initialized=!0,this._core.trigger("initialized",null,"navigation"))},this),"refreshed.owl.carousel":a.proxy(function(a){a.namespace&&this._initialized&&(this._core.trigger("refresh",null,"navigation"),this.update(),this.draw(),this._core.trigger("refreshed",null,"navigation"))},this)},this._core.options=a.extend({},e.Defaults,this._core.options),this.$element.on(this._handlers)};e.Defaults={nav:!1,navText:['<span aria-label="Previous">&#x2039;</span>','<span aria-label="Next">&#x203a;</span>'],navSpeed:!1,navElement:'button type="button"',navContainer:!1,navContainerClass:"owl-nav",navClass:["owl-prev","owl-next"],slideBy:1,dotClass:"owl-dot",dotsClass:"owl-dots",dots:!0,dotsEach:!1,dotsData:!1,dotsSpeed:!1,dotsContainer:!1},e.prototype.initialize=function(){var b,c=this._core.settings;this._controls.$relative=(c.navContainer?a(c.navContainer):a("<div>").addClass(c.navContainerClass).appendTo(this.$element)).addClass("disabled"),this._controls.$previous=a("<"+c.navElement+">").addClass(c.navClass[0]).html(c.navText[0]).prependTo(this._controls.$relative).on("click",a.proxy(function(a){this.prev(c.navSpeed)},this)),this._controls.$next=a("<"+c.navElement+">").addClass(c.navClass[1]).html(c.navText[1]).appendTo(this._controls.$relative).on("click",a.proxy(function(a){this.next(c.navSpeed)},this)),c.dotsData||(this._templates=[a('<button role="button" aria-label="carousel dot">').addClass(c.dotClass).append(a("<span>")).prop("outerHTML")]),this._controls.$absolute=(c.dotsContainer?a(c.dotsContainer):a("<div>").addClass(c.dotsClass).appendTo(this.$element)).addClass("disabled"),this._controls.$absolute.on("click","button",a.proxy(function(b){var d=a(b.target).parent().is(this._controls.$absolute)?a(b.target).index():a(b.target).parent().index();b.preventDefault(),this.to(d,c.dotsSpeed)},this));for(b in this._overrides)this._core[b]=a.proxy(this[b],this)},e.prototype.destroy=function(){var a,b,c,d,e;e=this._core.settings;for(a in this._handlers)this.$element.off(a,this._handlers[a]);for(b in this._controls)"$relative"===b&&e.navContainer?this._controls[b].html(""):this._controls[b].remove();for(d in this.overides)this._core[d]=this._overrides[d];for(c in Object.getOwnPropertyNames(this))"function"!=typeof this[c]&&(this[c]=null)},e.prototype.update=function(){var a,b,c,d=this._core.clones().length/2,e=d+this._core.items().length,f=this._core.maximum(!0),g=this._core.settings,h=g.center||g.autoWidth||g.dotsData?1:g.dotsEach||g.items;if("page"!==g.slideBy&&(g.slideBy=Math.min(g.slideBy,g.items)),g.dots||"page"==g.slideBy)for(this._pages=[],a=d,b=0,c=0;a<e;a++){if(b>=h||0===b){if(this._pages.push({start:Math.min(f,a-d),end:a-d+h-1}),Math.min(f,a-d)===f)break;b=0,++c}b+=this._core.mergers(this._core.relative(a))}},e.prototype.draw=function(){var b,c=this._core.settings,d=this._core.items().length<=c.items,e=this._core.relative(this._core.current()),f=c.loop||c.rewind;this._controls.$relative.toggleClass("disabled",!c.nav||d),c.nav&&(this._controls.$previous.toggleClass("disabled",!f&&e<=this._core.minimum(!0)),this._controls.$next.toggleClass("disabled",!f&&e>=this._core.maximum(!0))),this._controls.$absolute.toggleClass("disabled",!c.dots||d),c.dots&&(b=this._pages.length-this._controls.$absolute.children().length,c.dotsData&&0!==b?this._controls.$absolute.html(this._templates.join("")):b>0?this._controls.$absolute.append(new Array(b+1).join(this._templates[0])):b<0&&this._controls.$absolute.children().slice(b).remove(),this._controls.$absolute.find(".active").removeClass("active"),this._controls.$absolute.children().eq(a.inArray(this.current(),this._pages)).addClass("active"))},e.prototype.onTrigger=function(b){var c=this._core.settings;b.page={index:a.inArray(this.current(),this._pages),count:this._pages.length,size:c&&(c.center||c.autoWidth||c.dotsData?1:c.dotsEach||c.items)}},e.prototype.current=function(){var b=this._core.relative(this._core.current());return a.grep(this._pages,a.proxy(function(a,c){return a.start<=b&&a.end>=b},this)).pop()},e.prototype.getPosition=function(b){var c,d,e=this._core.settings;return"page"==e.slideBy?(c=a.inArray(this.current(),this._pages),d=this._pages.length,b?++c:--c,c=this._pages[(c%d+d)%d].start):(c=this._core.relative(this._core.current()),d=this._core.items().length,b?c+=e.slideBy:c-=e.slideBy),c},e.prototype.next=function(b){a.proxy(this._overrides.to,this._core)(this.getPosition(!0),b)},e.prototype.prev=function(b){a.proxy(this._overrides.to,this._core)(this.getPosition(!1),b)},e.prototype.to=function(b,c,d){var e;!d&&this._pages.length?(e=this._pages.length,a.proxy(this._overrides.to,this._core)(this._pages[(b%e+e)%e].start,c)):a.proxy(this._overrides.to,this._core)(b,c)},a.fn.owlCarousel.Constructor.Plugins.Navigation=e}(window.Zepto||window.jQuery,window,document),function(a,b,c,d){"use strict";var e=function(c){this._core=c,this._hashes={},this.$element=this._core.$element,this._handlers={"initialized.owl.carousel":a.proxy(function(c){c.namespace&&"URLHash"===this._core.settings.startPosition&&a(b).trigger("hashchange.owl.navigation")},this),"prepared.owl.carousel":a.proxy(function(b){if(b.namespace){var c=a(b.content).find("[data-hash]").addBack("[data-hash]").attr("data-hash");if(!c)return;this._hashes[c]=b.content}},this),"changed.owl.carousel":a.proxy(function(c){if(c.namespace&&"position"===c.property.name){var d=this._core.items(this._core.relative(this._core.current())),e=a.map(this._hashes,function(a,b){return a===d?b:null}).join();if(!e||b.location.hash.slice(1)===e)return;b.location.hash=e}},this)},this._core.options=a.extend({},e.Defaults,this._core.options),this.$element.on(this._handlers),a(b).on("hashchange.owl.navigation",a.proxy(function(a){var c=b.location.hash.substring(1),e=this._core.$stage.children(),f=this._hashes[c]&&e.index(this._hashes[c]);f!==d&&f!==this._core.current()&&this._core.to(this._core.relative(f),!1,!0)},this))};e.Defaults={URLhashListener:!1},e.prototype.destroy=function(){var c,d;a(b).off("hashchange.owl.navigation");for(c in this._handlers)this._core.$element.off(c,this._handlers[c]);for(d in Object.getOwnPropertyNames(this))"function"!=typeof this[d]&&(this[d]=null)},a.fn.owlCarousel.Constructor.Plugins.Hash=e}(window.Zepto||window.jQuery,window,document),function(a,b,c,d){function e(b,c){var e=!1,f=b.charAt(0).toUpperCase()+b.slice(1);return a.each((b+" "+h.join(f+" ")+f).split(" "),function(a,b){if(g[b]!==d)return e=!c||b,!1}),e}function f(a){return e(a,!0)}var g=a("<support>").get(0).style,h="Webkit Moz O ms".split(" "),i={transition:{end:{WebkitTransition:"webkitTransitionEnd",MozTransition:"transitionend",OTransition:"oTransitionEnd",transition:"transitionend"}},animation:{end:{WebkitAnimation:"webkitAnimationEnd",MozAnimation:"animationend",OAnimation:"oAnimationEnd",animation:"animationend"}}},j={csstransforms:function(){return!!e("transform")},csstransforms3d:function(){return!!e("perspective")},csstransitions:function(){return!!e("transition")},cssanimations:function(){return!!e("animation")}};j.csstransitions()&&(a.support.transition=new String(f("transition")),a.support.transition.end=i.transition.end[a.support.transition]),j.cssanimations()&&(a.support.animation=new String(f("animation")),a.support.animation.end=i.animation.end[a.support.animation]),j.csstransforms()&&(a.support.transform=new String(f("transform")),a.support.transform3d=j.csstransforms3d())}(window.Zepto||window.jQuery,window,document);
$(document).ready(function() {
    $('.owl-carousel').each(function () {
        var carouselCtn = $(this);
        var options = carouselCtn.data('options');
        carouselCtn.owlCarousel(options);

        if (options && options.removeHiddenItemTabIndex) {
            removeHiddenItemTabIndex(carouselCtn);
            $(this).on('translated.owl.carousel', function (event) {
                removeHiddenItemTabIndex(carouselCtn);
            });
        }

        updateDotsAriaLabel($(this));
        updateArrowPosition($(this));

        carouselCtn.on('changed.owl.carousel', function(event) {
            setTimeout(function (){
                var imageHeight = carouselCtn.find('.center .page-hero figure.mobile-only').outerHeight();
                carouselCtn.find('.owl-nav > button').css('top',  (imageHeight/2) - 12)
            },50);
        });

        removeAutoPlayOnMobile(carouselCtn)
    });

    $('.drumstick-carousel .owl-carousel').each(function () {
        updateDrumstickAriaHidden($(this));
    });


    function updateDrumstickAriaHidden(carouselCtn) {
        carouselCtn.find(".feature-text-below > span.title").removeAttr("aria-hidden");
    }

    function removeAutoPlayOnMobile(carouselCtn) {
        if ($(window).width() < 992) {
            var carousel = carouselCtn.data('owl.carousel');
            carousel.settings.autoplay = false;
            carousel.options.autoplay = false;
            carouselCtn.trigger('refresh.owl.carousel');
        } else {
            if ($('.cmp-carousel').data('cmp-autoplay')) {
                var carousel = carouselCtn.data('owl.carousel');
                if (!carousel.settings.autoplay) {
                    carousel.settings.autoplay = true;
                    carousel.options.autoplay = true;
                    carouselCtn.trigger('refresh.owl.carousel');
                }
            }
        }
    }
    // When need to remove hidden item's (a) TabIndex
    function removeHiddenItemTabIndex(carouselCtn) {
        var items = carouselCtn.find('div.owl-item');

        if (!items || items.length === 0) {
            return;
        }

        $(carouselCtn).each((index, element) => removeIdAttributeInCarousel($(element)));

        for(i = 0; i < items.length; i++) {
            var linkItems = $(items[i]).find('a, iframe');
            linkItems.each(function (idx, link) {
                if ($(items[i]).hasClass('active')) {
                    $(link).attr('tabindex', '0');
                    $(items[i]).find('div:first-child').attr('aria-hidden','false');
                } else {
                    $(link).attr('tabindex', '-1');     
                    $(items[i]).find('div:first-child').attr('aria-hidden','true');  
                }
            });
        }
    }

    function updateDotsAriaLabel(carouselCtn) {
        var dots = carouselCtn.find('.owl-dot');
        dots.each(function (idx, element) {
            let itemNum = idx + 1;
            $(element).attr('aria-label', 'Carousel slide indicator ' + itemNum + ' of ' + dots.length);
        });
    }

    function updateArrowPosition(carouselCtn) {
        var owlNav = carouselCtn.find('.owl-nav').clone();
        owlNav.find('.owl-next').remove();
        carouselCtn.find('.owl-prev').remove();
        carouselCtn.prepend(owlNav);
        $(carouselCtn.find('.owl-prev')).click(function () {
            carouselCtn.trigger('prev.owl.carousel');
        });
        
    }

    function removeIdAttributeInCarousel(carouselItems) {
        var elementsWithID = carouselItems.find('[id]');
        if (elementsWithID.length > 0) {
            elementsWithID.each((index, element) => {
                $(element).removeAttr('id');
            })
        }
    }

    $(window).on('resize', function() {
        setTimeout(function (){
            $('.owl-carousel').each(function () {
                removeAutoPlayOnMobile($(this));
                var options = $(this).data('options');
                $(this).owlCarousel(options);
                removeHiddenItemTabIndex($(this));
                updateDotsAriaLabel($(this));
            });
        },500);
    });
});

/*
*   This content is licensed according to the W3C Software License at
*   https://www.w3.org/Consortium/Legal/2015/copyright-software-and-document
*/
var MenubarItem = function (domNode, menuObj) {
	this.domNode = domNode;
	this.hasFocus = false;
	this.hasHover = false;
	this.isMenubarItem = true;
	this.isMobile = window.innerWidth < 992;
	this.keyCode = Object.freeze({
		'TAB': 9,
		'RETURN': 13,
		'ESC': 27,
		'SPACE': 32,
		'PAGEUP': 33,
		'PAGEDOWN': 34,
		'END': 35,
		'HOME': 36,
		'LEFT': 37,
		'UP': 38,
		'RIGHT': 39,
		'DOWN': 40
	});
	this.menu = menuObj;
	this.navType = menuObj.navType;
	this.popupMenu = false;
};

MenubarItem.prototype.init = function () {
	this._boundMouseover = this.handleMouseover.bind(this);
	this._boundMouseout = this.handleMouseout.bind(this);
	this._boundKeydown = this.handleKeydown.bind(this);
	this._boundKeydownMobile = this.handleKeydownMobile.bind(this);
	this._boundSubMenuClick = this.handleSubMenuClick.bind(this);

    if (window.innerWidth >= 992) {
		this.setDesktopEventListeners();	
	} else {
		this.setMobileEvenListeners();
	}

    var nextElement = this.domNode.parentElement.querySelector("ul");

    if (nextElement && nextElement.tagName === 'UL') {
     	this.popupMenu = new PopupMenu(nextElement, this);
        this.popupMenu.init();
    } 
};

MenubarItem.prototype.setDesktopEventListeners = function () {
	this.domNode.addEventListener('keydown', this._boundKeydown);
	this.domNode.parentElement.addEventListener('mouseover', this._boundMouseover);
	this.domNode.parentElement.addEventListener('mouseout', this._boundMouseout);
}

MenubarItem.prototype.setMobileEvenListeners = function () {
	this.domNode.addEventListener('keydown', this._boundKeydownMobile);
	var submenuButton = this.domNode.querySelector('.icon-angle-right');
	
	if (submenuButton) {
		this.domNode.addEventListener('click', this._boundSubMenuClick);
	}
}

MenubarItem.prototype.destroy = function() {
	if (this.popupMenu) {
		this.popupMenu.destroy();
	} 

	const submenuToggle = this.domNode.querySelector('[id*="submenu-toggle-"]');

	if (this.isMobile && submenuToggle) {
		submenuToggle.removeEventListener('click', this._boundSubMenuClick);
	}	

	this.domNode.parentElement.removeEventListener('mouseover', this._boundMouseover);
	this.domNode.parentElement.removeEventListener('mouseout', this._boundMouseout);

	this.domNode.removeEventListener('keydown', this._boundKeydown);
	this.domNode.removeEventListener('keydown', this._boundKeydownMobile);
}

MenubarItem.prototype.handleKeydownMobile = function (event) {
	if (!document.querySelector('.nav-wrap').classList.contains('menu-open')) return;
	
	const char = event.key;
	function isPrintableCharacter (str) {
		return str.length === 1 && str.match(/\S/);
	}

	let preventDefault = false;

	const isMenuButton = event.currentTarget.matches('button, .mobile-btn');

	switch (event.keyCode) {
		case this.keyCode.SPACE:
		case this.keyCode.RIGHT:
			if (this.popupMenu && !isMenuButton) {
				this.popupMenu.openSubmenu();
				this.popupMenu.setFocusToFirstItem();
				preventDefault = true;
			}
			
			break;
			
		case this.keyCode.LEFT:
			preventDefault = true;
			break;
			
		case this.keyCode.UP:
			this.menu.setFocusToPreviousItem(this);
			preventDefault = true;
			break;

		case this.keyCode.HOME:
		case this.keyCode.PAGEUP:
			this.menu.setFocusToFirstItem();
			preventDefault = true;
			break;

		case this.keyCode.END:
		case this.keyCode.PAGEDOWN:
			this.menu.setFocusToLastItem();
			preventDefault = true;
			break;

		case this.keyCode.DOWN:
			this.menu.setFocusToNextItem(this);
			preventDefault = true;
			break;
		
		case this.keyCode.TAB: 
			if (event.shiftKey) {
				this.menu.setFocusToPreviousItem(this);
				preventDefault = true;
			} else {
				this.menu.setFocusToNextItem(this);
				preventDefault = true;
			}
			break;

		case this.keyCode.ESC:
			MenuManager.toggle();
			break;

		default:
			if (isPrintableCharacter(char)) {
				this.menu.setFocusByFirstCharacter(this, char);
			}
			break;
	}

	if (preventDefault) {
        event.stopPropagation();
        event.preventDefault();
    }
};

MenubarItem.prototype.handleKeydown = function (event) {
	var tgt = event.currentTarget,
		char = event.key,
		preventDefault = false,
		clickEvent;

	function isPrintableCharacter (str) {
		return str.length === 1 && str.match(/\S/);
	}

	switch (event.keyCode) {
		case this.keyCode.SPACE:
		case this.keyCode.DOWN:
			if (this.popupMenu) {
				this.popupMenu.open();
				this.popupMenu.setFocusToFirstItem();
				preventDefault = true;
			}

			break;

		case this.keyCode.LEFT:
			this.menu.setFocusToPreviousNeighborDesktop(this);
			preventDefault = true;
			break;

		case this.keyCode.RIGHT:
			this.menu.setFocusToNextNeighborDesktop(this);
			preventDefault = true;
			break;

		case this.keyCode.UP:
			if (this.popupMenu) {
				this.popupMenu.open();
				this.popupMenu.setFocusToLastItem();
				preventDefault = true;
			}
			break;

		case this.keyCode.HOME:
		case this.keyCode.PAGEUP:
			this.menu.setFocusToFirstItem();
			preventDefault = true;
			break;

		case this.keyCode.END:
		case this.keyCode.PAGEDOWN:
			this.menu.setFocusToLastItem();
			preventDefault = true;
			break;

		case this.keyCode.TAB:
			if (this.popupMenu) {
				this.popupMenu.close(true);
			} 
			break;

		case this.keyCode.ESC:
			if (this.popupMenu) {
				this.popupMenu.close(true);
			}
			break;

		default:
			if (isPrintableCharacter(char)) {
				this.menu.setFocusByFirstCharacter(this, char);
				preventDefault = true;
			}

			break;
	}

	if (preventDefault) {
		event.stopPropagation();
		event.preventDefault();
	}
};

MenubarItem.prototype.setExpanded = function (value) {
	if (value) {
		this.domNode.setAttribute('aria-expanded', 'true');
	} else {
		this.domNode.setAttribute('aria-expanded', 'false');
	}
};

MenubarItem.prototype.handleFocus = function (event) {
  	this.menu.hasFocus = true;
};

MenubarItem.prototype.handleBlur = function (event) {
  	this.menu.hasFocus = false;
};

MenubarItem.prototype.handleMouseover = function (event) {
	this.hasHover = true;
	
	if (this.popupMenu) {
		this.popupMenu.open();
	}
};

MenubarItem.prototype.handleMouseout = function (event) {
	this.hasHover = false;
	
	if (this.popupMenu) {
		setTimeout(this.popupMenu.close.bind(this.popupMenu, false), 1);
	}
};

MenubarItem.prototype.handleSubMenuClick = function (event) {
	if (event.target.nodeName === 'A') {
		// default link behavior
		return;
	}

	event.preventDefault();
	event.stopPropagation(); 
	this.popupMenu.openSubmenu();
};

/*
*   This content is licensed according to the W3C Software License at
*   https://www.w3.org/Consortium/Legal/2015/copyright-software-and-document
*/
var Menubar = function (config) {
	this.isMenubar = true;

	this.domNode = config.domNode;
	this.firstChars = []; // See Menubar init method
	this.firstItem = null; // See Menubar init method
	this.lastItem = null; // See Menubar init method
	this.hasFocus = false; // See MenubarItem handleFocus, handleBlur
	this.hasHover = false; // See Menubar handleMouseover, handleMouseout
	this.menuBtn = config.menuBtn;
	this.menubarItems = []; // See Menubar init method
	this.menuItems = config.menuItems;
	this.navType = config.navType;
	this.tier = 1;
	this.utilityNav = config.utilityNav;
};

/*
*   @method Menubar.prototype.init
*
*   @desc
*       Adds ARIA role to the menubar node
*       Traverse menubar children for A elements to configure each A element as a ARIA menuitem
*       and populate menuitems array. Initialize firstItem and lastItem properties.
*/
Menubar.prototype.init = function () {
	let textContent;
	
	if (!this.menuItems || !this.menuItems.length) return;

	[ this.menuBtn, ...this.menuItems, ...this.utilityNav ].forEach((el) => {
		if (!el) return;

		const menuElementDomNode = el.matches('button, .mobile-btn') ? el : el.querySelector('a');

		if (!menuElementDomNode) return;

		const menubarItem = new MenubarItem(menuElementDomNode, this);
		menubarItem.init();

		this.menubarItems.push(menubarItem);

		textContent = menuElementDomNode.textContent.trim();
		this.firstChars.push(textContent.substring(0, 1).toLowerCase());
	});

	if (this.menubarItems.length) {
		this.firstItem = this.menubarItems[0];
		this.lastItem = this.menubarItems[ this.menubarItems.length - 1 ];
	}

	document.addEventListener('requestMenuOpen', function(event) {
		if (!event.detail.isOpen) return;

		setTimeout(() => {
			this.domNode.firstElementChild.querySelector('a').focus();
		}, 10);
	}.bind(this));
};

Menubar.prototype.destroy = function() {
	if (this.menubarItems && this.menubarItems.length) {
		this.menubarItems.forEach((el) => el.destroy());
	}

	document.removeEventListener('requestMenuOpen', function(){});
}

Menubar.prototype.setFocusToItem = function (newItem) {

	var flag = false;

	for (var i = 0; i < this.menubarItems.length; i++) {
		var mbi = this.menubarItems[i];

		if (mbi.domNode.tabIndex == 0) {
			flag = mbi.domNode.getAttribute('aria-expanded') === 'true';
		}
	}

	newItem.domNode.focus();

	if (flag && newItem.popupMenu) {
		newItem.popupMenu.open();
	}
};

Menubar.prototype.setFocusToFirstItem = function (flag) {
  	this.setFocusToItem(this.firstItem);
};

Menubar.prototype.setFocusToLastItem = function (flag) {
  this.setFocusToItem(this.lastItem);
};

Menubar.prototype.setFocusToPreviousItem = function (currentItem) {
	var index = this.menubarItems.indexOf(currentItem);;

	if (index === 0) {
		newItem = this.lastItem;
	} else {
		newItem = this.menubarItems[ index - 1 ];
	}

	newItem.domNode.focus();
};

Menubar.prototype.setFocusToNextItem = function (currentItem) {
    var index = this.menubarItems.indexOf(currentItem);
    var newItem;

    if (index >= this.menubarItems.length - 1) {
        newItem = this.menubarItems[0];
    } else {
        newItem = this.menubarItems[index + 1];
    }

	console.log(newItem.domNode.innerText);

    if (newItem) {
        this.setFocusToItem(newItem);
    }
};

Menubar.prototype.setFocusByFirstCharacter = function (currentItem, char) {
	var start, index, char = char.toLowerCase();
	var flag = currentItem.domNode.getAttribute('aria-expanded') === 'true';

	// Get start index for search based on position of currentItem
	start = this.menubarItems.indexOf(currentItem) + 1;

	if (start === this.menubarItems.length) {
		start = 0;
	}

	// Check remaining slots in the menu
	index = this.getIndexFirstChars(start, char);

	// If not found in remaining slots, check from beginning
	if (index === -1) {
		index = this.getIndexFirstChars(0, char);
	}

	// If match was found...
	if (index > -1) {
		this.setFocusToItem(this.menubarItems[ index ]);
	}
};

Menubar.prototype.getIndexFirstChars = function (startIndex, char) {
	for (var i = startIndex; i < this.firstChars.length; i++) {
		if (char === this.firstChars[ i ]) {
			return i;
		}
	}

	return -1;
};

Menubar.prototype.setFocusToNextNeighborDesktop = function(currentItem) {
    var index = this.menubarItems.indexOf(currentItem);

	if (index < this.menubarItems.length - 1) {
		const newItem = this.menubarItems[index + 1];

		if (!newItem) return;
		this.setFocusToItem(newItem);
		return;
	}

	let focusItem = document.querySelector('figure.logo a');

	if (currentItem.navType === "right") {
		focusItem = document.querySelector('a.cmp-button__btn')
	}

	focusItem.focus();
};

Menubar.prototype.setFocusToPreviousNeighborDesktop = function(currentItem) {
    var index = this.menubarItems.indexOf(currentItem);

	if (index > 0) {
		const newItem = this.menubarItems[index - 1];

		if (!newItem) return;
		this.setFocusToItem(newItem);
		return;
	}

	let focusItem = document.querySelector('.menu.left-container li a');
	
	if (currentItem.navType === "right") {
		focusItem = document.querySelector('figure.logo a');
	} 

	focusItem.focus();
};

/*
*   This content is licensed according to the W3C Software License at
*   https://www.w3.org/Consortium/Legal/2015/copyright-software-and-document
*/
var MenuItem = function (domNode, menuObj) {

	if (typeof popupObj !== 'object') {
		popupObj = false;
	}

	this.isMobile = false;

	if (window.innerWidth < 992) {
		this.isMobile = true;
	}

	this.domNode = domNode;
	this.menu = menuObj;
	this.popupMenu = false;
	this.isMenubarItem = false;

	this.keyCode = Object.freeze({
		'TAB': 9,
		'RETURN': 13,
		'ESC': 27,
		'SPACE': 32,
		'PAGEUP': 33,
		'PAGEDOWN': 34,
		'END': 35,
		'HOME': 36,
		'LEFT': 37,
		'UP': 38,
		'RIGHT': 39,
		'DOWN': 40
	});
};

MenuItem.prototype.init = function () {
	this.domNode.tabIndex = -1;

	var nextElement = this.domNode.parentElement.querySelector("ul");

	if (nextElement && nextElement.tagName === 'UL') {
		this.popupMenu = new PopupMenu(nextElement, this);
		this.popupMenu.init();
	}

	this._boundClick = this.handleClick.bind(this);
	this._boundKeydown = this.handleKeydown.bind(this);
    this._boundMouseout = this.handleMouseout.bind(this);
	this._boundMouseover = this.handleMouseover.bind(this);
	this._boundSubMenuClick = this.handleSubMenuClick.bind(this);

	this.setCommonEvents();

	if (window.innerWidth >= 992) {
		this.setDesktopEvents();
	} else { 
		this.setMobileMenuEvents();
	}
};

MenuItem.prototype.setCommonEvents = function() {
	this.domNode.addEventListener('keydown', this._boundKeydown);
	this.domNode.addEventListener('click', this._boundClick);
}

MenuItem.prototype.setDesktopEvents = function() {
	this.domNode.parentElement.addEventListener('mouseover', this._boundMouseover);
    this.domNode.parentElement.addEventListener('mouseout', this._boundMouseout);
}

MenuItem.prototype.setMobileMenuEvents = function () {
	const submenuButton = this.domNode.querySelector('[id*="submenu-toggle-"]');

	if (!submenuButton) {
		return;
	};
}

MenuItem.prototype.destroy = function() {
	this.domNode.removeEventListener('keydown', this._boundKeydown);
	this.domNode.removeEventListener('click', this._boundClick);
	this.domNode.parentElement.removeEventListener('mouseover', this._boundMouseover);
    this.domNode.parentElement.removeEventListener('mouseout', this._boundMouseout);

	const submenuButton = this.domNode.querySelector('[id*="submenu-toggle-"]');

	if (submenuButton) {
		submenuButton.removeEventListener('click', this._boundSubMenuClick);
	}

	if (this.popupMenu) {
		this.popupMenu.destroy();
	}
}

MenuItem.prototype.isExpanded = function () {
  return this.domNode.getAttribute('aria-expanded') === 'true';
};

/* EVENT HANDLERS */

MenuItem.prototype.handleKeydown = function (event) {
	const tgt  = event.currentTarget;
	const char = event.key;
	let flag = false
	let	clickEvent;

	function isPrintableCharacter (str) {
		return str.length === 1 && str.match(/\S/);
	}

	switch (event.keyCode) {
		case this.keyCode.SPACE:
		case this.keyCode.RETURN:
			if (this.popupMenu) {
				this.popupMenu.open();
				this.popupMenu.setFocusToFirstItem();
			} else {

				// Create simulated mouse event to mimic the behavior of ATs
				// and let the event handler handleClick do the housekeeping.
				try {
					clickEvent = new MouseEvent('click', {
						'view': window,
						'bubbles': true,
						'cancelable': true
					});
				} catch (err) {
					if (document.createEvent) {
						// DOM Level 3 for IE 9+
						clickEvent = document.createEvent('MouseEvents');
						clickEvent.initEvent('click', true, true);
					}
				}

				tgt.dispatchEvent(clickEvent);
			}

			flag = true;
			break;

		case this.keyCode.UP:
			this.menu.setFocusToPreviousItem(this);
			flag = true;
			break;

		case this.keyCode.DOWN:
			this.menu.setFocusToNextItem(this);
			flag = true;
			break;

		case this.keyCode.LEFT:
			if (this.isMobile) {
				this.menu.closeMobile();
				this.menu.setFocusToController();
				MobileNavStack.goBack();
			} else {
				this.menu.setFocusToController('previous', true);
				this.menu.close(true);
			}

			flag = true;
			break;

		case this.keyCode.RIGHT:
			if (!this.popupMenu) {
				return;
			}
			
			this.popupMenu.open();
			this.popupMenu.setFocusToFirstItem();

			flag = true;
			break;

		case this.keyCode.HOME:
		case this.keyCode.PAGEUP:
		this.menu.setFocusToFirstItem();
		flag = true;
		break;

		case this.keyCode.END:
		case this.keyCode.PAGEDOWN:
			this.menu.setFocusToLastItem();
			flag = true;
			break;

		case this.keyCode.ESC:
			if (this.isMobile) {
				this.menu.closeMobile();
				this.menu.setFocusToController();
				MobileNavStack.goBack();
			} else {
				this.menu.setFocusToController();
				this.menu.close(true);
			}

			flag = true;
			break;

		case this.keyCode.TAB:
			if (event.shiftKey) {
				this.menu.setFocusToPreviousItem(this);
			} else {
				this.menu.setFocusToNextItem(this);
			}

			flag = true;
			break;

		default:
			if (isPrintableCharacter(char)) {
				this.menu.setFocusByFirstCharacter(this, char);
				flag = true;
			}

			break;
	}

	if (flag) {
		event.stopPropagation();
		event.preventDefault();
	}
};

MenuItem.prototype.setExpanded = function (value) {
	if (value) {
		this.domNode.setAttribute('aria-expanded', 'true');
	} else {
		this.domNode.setAttribute('aria-expanded', 'false');
	}
};

MenuItem.prototype.handleClick = function (event) {
	this.menu.setFocusToController();
	this.menu.close(true);
};

MenuItem.prototype.handleFocus = function (event) {
	this.menu.hasFocus = true;
};

MenuItem.prototype.handleBlur = function (event) {
	this.menu.hasFocus = false;
	setTimeout(this.menu.close.bind(this.menu, false), 1);
};

MenuItem.prototype.handleMouseover = function (event) {
	this.menu.hasHover = true;
	
	if (this.popupMenu) {
		this.popupMenu.hasHover = true;
		this.popupMenu.open();
	}
};

MenuItem.prototype.handleMouseout = function (event) {
	if (this.popupMenu) {
		this.popupMenu.hasHover = false;
		this.popupMenu.close(true);
	}

	this.menu.hasHover = false;
	setTimeout(this.menu.close.bind(this.menu, false), 300);
};

MenuItem.prototype.handleSubMenuClick = function (event) {
	if (!this.popupMenu) {
		return
	};
	
	event.preventDefault();
	this.popupMenu.openSubmenu();
};

/*
*   This content is licensed according to the W3C Software License at
*   https://www.w3.org/Consortium/Legal/2015/copyright-software-and-document
*/
var PopupMenu = function (domNode, controllerObj) {
	var elementChildren;
	var msgPrefix = 'PopupMenu constructor argument domNode ';

	// Check whether domNode is a DOM element
	if (!domNode instanceof Element) {
		throw new TypeError(msgPrefix + 'is not a DOM Element.');
	}

	// Check whether domNode has child elements
	if (domNode.childElementCount === 0) {
		throw new Error(msgPrefix + 'has no element children.');
	}

	// Check whether domNode descendant elements have A elements
	var childElement = domNode.firstElementChild;

	while (childElement) {
		var menuitem = childElement.firstElementChild;

		if (menuitem && menuitem === 'A') {
			throw new Error(msgPrefix + 'has descendant elements that are not A elements.');
		}

		childElement = childElement.nextElementSibling;
	}

	this.controller = controllerObj;
	this.domNode = domNode;
	this.isMenubar = false;
	this.firstChars = []; // See PopupMenu init method
	this.firstItem = null; // See PopupMenu init method
	this.lastItem = null; // See PopupMenu init method
	this.hasFocus = false; // See MenuItem handleFocus, handleBlur
	this.hasHover = false; // See PopupMenu handleMouseover, handleMouseout
	this.menuitems = []; // See PopupMenu init method
	this.tier = 2;
};

/*
*   @method PopupMenu.prototype.init
*
*   @desc
*       Add domNode event listeners for mouseover and mouseout. Traverse
*       domNode children to configure each menuitem and populate menuitems
*       array. Initialize firstItem and lastItem properties.
*/
PopupMenu.prototype.init = function () {
  	var childElement;
	var menuElement;
	var menuItem;
	var textContent;
	var numItems; 
	var label;

	

	// Traverse the element children of domNode: configure each with
	// menuitem role behavior and store reference in menuitems array.
	childElement = this.domNode.firstElementChild;

	while (childElement) {
		menuElement = childElement.firstElementChild;

		if (menuElement && menuElement.tagName === 'A') {
			menuItem = new MenuItem(menuElement, this);
			menuItem.init();
			this.menuitems.push(menuItem);
			textContent = menuElement.textContent.trim();
			this.firstChars.push(textContent.substring(0, 1).toLowerCase());
		}

		childElement = childElement.nextElementSibling;
	}

	// Use populated menuitems array to initialize firstItem and lastItem.
	numItems = this.menuitems.length;

	if (numItems > 0) {
		this.firstItem = this.menuitems[0];
		this.lastItem = this.menuitems[ numItems - 1 ];
	}

	this._boundMouseover = this.handleMouseover.bind(this);
    this._boundMouseout = this.handleMouseout.bind(this);

	this.setEvents();
};

PopupMenu.prototype.setEvents = function() {
	this.domNode.addEventListener('mouseover', this._boundMouseover);
	this.domNode.addEventListener('mouseout', this._boundMouseout);
}

PopupMenu.prototype.destroy = function() {
	if (this.menuitems && this.menuitems.length) {
		this.menuitems.forEach(el => el.destroy());
	}

	this.domNode.removeEventListener('mouseover', this._boundMouseover);
	this.domNode.removeEventListener('mouseout', this._boundMouseout);

	this.domNode.classList.remove('submenu-active');
	this.domNode.style = "";

	MobileNavStack.clear();
}

/* EVENT HANDLERS */
PopupMenu.prototype.handleMouseover = function (event) {
	this.hasHover = true;
};

PopupMenu.prototype.handleMouseout = function (event) {
	this.hasHover = false;
	setTimeout(this.close.bind(this, false), 1);
};

/* FOCUS MANAGEMENT METHODS */
PopupMenu.prototype.setFocusToController = function (command, flag) {
	if (typeof command !== 'string') {
		command = '';
	}

  	function setFocusToMenubarItem (controller, close) {
		while (controller) {
			if (controller.isMenubarItem) {
				controller.domNode.focus();

				return controller;
			} else {
				if (close) {
					controller.menu.close(true);
				}

				controller.hasFocus = false;
			}

			controller = controller.menu.controller;
		}

		return false;
	}

	if (command === '') {
		if (this.controller && this.controller.domNode) {
			this.controller.domNode.focus();
		}

		return;
	}

  	if (!this.controller.isMenubarItem) {
		this.controller.domNode.focus();
		this.close();

		if (command === 'next') {
			var menubarItem = setFocusToMenubarItem(this.controller, false);

			if (menubarItem) {
				menubarItem.menu.setFocusToNextItem(menubarItem, flag);
			}
		}
  	} else {
		if (command === 'previous') {
			this.controller.menu.setFocusToPreviousItem(this.controller, flag);
		} else if (command === 'next') {
			this.controller.menu.setFocusToNextItem(this.controller, flag);
		}
  	}
};

PopupMenu.prototype.openSubmenu = function () {
	MobileNavStack.push(this);
	this.domNode.classList.add('submenu-active');
	this.setFocusToFirstItem();
}

PopupMenu.prototype.closeMobile = function () {
    this.domNode.classList.remove('submenu-active');
    this.controller.setExpanded(false);
};

PopupMenu.prototype.setFocusToFirstItem = function () {
	setTimeout(() => {
		this.firstItem.domNode.focus();
	}, 150);
};

PopupMenu.prototype.setFocusToLastItem = function () {
	this.lastItem.domNode.focus();
};

PopupMenu.prototype.setFocusToPreviousItem = function (currentItem) {
	var index;

	if (currentItem === this.firstItem) {
		this.lastItem.domNode.focus();
	} else {
		index = this.menuitems.indexOf(currentItem);
		this.menuitems[ index - 1 ].domNode.focus();
	}
};

PopupMenu.prototype.setFocusToNextItem = function (currentItem) {
	var index;
	
	if (currentItem === this.lastItem) {
		this.firstItem.domNode.focus();
	} else {
		index = this.menuitems.indexOf(currentItem);
		this.menuitems[ index + 1 ].domNode.focus();
	}
};

PopupMenu.prototype.setFocusByFirstCharacter = function (currentItem, char) {
	var start;
	var index;
	var char = char.toLowerCase();

	// Get start index for search based on position of currentItem
	start = this.menuitems.indexOf(currentItem) + 1;

	if (start === this.menuitems.length) {
		start = 0;
	}

	// Check remaining slots in the menu
	index = this.getIndexFirstChars(start, char);

	// If not found in remaining slots, check from beginning
	if (index === -1) {
		index = this.getIndexFirstChars(0, char);
	}

	// If match was found...
	if (index > -1) {
		this.menuitems[ index ].domNode.focus();
	}
};

PopupMenu.prototype.getIndexFirstChars = function (startIndex, char) {
	for (var i = startIndex; i < this.firstChars.length; i++) {
		if (char === this.firstChars[ i ]) {
			return i;
		}
	}

	return -1;
};

PopupMenu.prototype.setMenuItemsContainerWidth = function(itemsContainer, elements) {
	if (itemsContainer.getBoundingClientRect().x > 0) {
		return;
	}

	itemsContainer.classList.add("out-of-bounds");
}

PopupMenu.prototype.setMenuItemsContainerHeight = function(itemsContainer, elements) {
	// leaving this as a placeholder if needed, but height and width of the popup menu is now controlled via CSS

	// link height with padding
	// amount links 
	// sum of inks = menu height

	// space for menu = mainnavigation main-nav ].getBoundingClientRect().y + height

	// if menu height >= space for menu
	//  
}

/* MENU DISPLAY METHODS */
PopupMenu.prototype.open = function (message) {
	if (window.innerWidth < 992) {
		return;
	}

  	// Set CSS properties
	const itemsContainer = this.domNode;

  	if (this.controller.isMenubarItem) {
		itemsContainer.classList.add('menu-open');
		const elements = itemsContainer.querySelectorAll("li");
		this.setMenuItemsContainerWidth(itemsContainer, elements);
 	}

  	this.controller.setExpanded(true);
};

PopupMenu.prototype.close = function (forceCloseMenu) {
	// 1. Check if any child popup has focus (to prevent accidental closing of sub-menus)
    const childHasFocus = this.menuitems.some(mi => mi.popupMenu && mi.popupMenu.hasFocus);
    
    // 2. Consolidate the "Stay Open" logic
    const keepMenuOpen = !forceCloseMenu && (this.hasFocus || this.hasHover || this.controller.hasHover || childHasFocus);
    
    if (keepMenuOpen) {
        return;
    }
	
	if (window.innerWidth >= 992) {
		this.domNode.classList.remove("out-of-bounds");
		this.domNode.classList.remove('menu-open');

		if (!this.domNode.classList.contains('second-tier')) {
		} else {
			this.domNode.classList.remove('transform');
			this.domNode.parentElement.querySelector("a").classList.remove("active");
		}
	}

	this.controller.setExpanded(false);
};

$(document).ready(function () {
    $(".cmp-search__input").keyup(function (e) {
        if (e.keyCode == 13 && $(".cmp-search__item--is-focused").length == 0) {
            triggerSearch();
        }
    });

    $("button.search-submit").click(function () {
        triggerSearch();
    });

    $("button.search.on.active").click(function(e) {
        $(".cmp-search__input").focus();
    });

    function triggerSearch() {
        if ($(".cmp-search__input").val().length < 1) {
            return;
        }
        window.location.href = $("a.search-destination").attr("href") + "?q=" + encodeURIComponent($(".cmp-search__input").val());
        $(document).trigger('formSubmit', ['search', 'global search', 'search by search term', '']);
    }
});
$(document).ready(function () {
    $('.cmp-carousel .owl-item .cmp-container').each(function () {
        var container = $(this);
        var img = container.find('.feature-card img');
        var altText = container.find('.cmp-text').text().trim();
        if (!img.attr("alt")) {
            img.attr("alt", altText);
        }
    });
});

$(document).ready(function () {
    const listIframe = $('iframe');

    if (!listIframe) {
        return;
    }

    listIframe.each(function () {
        const item = $(this);
        const src = item.attr('src').match(/[^/]*$/)[0];

        if (src) {
            const idVideo = src.split('?')[0];
            const vidUrl = 'https://www.youtube.com/watch?v=' + idVideo;

            fetch(`https://noembed.com/embed?dataType=json&url=${vidUrl}`)
                .then((res) => res.json())
                .then((data) => {
                    if (data.title) {
                        item.attr('aria-label', data.title);
                    }
                });
        }
    });
});

$(document).ready(function(){
    $('.social').each(function () {
        const socialItems = $(this).find('ul li');
        if(socialItems) {
            const ulSocial = $(this).find('ul');
            const newSocialItems = [...socialItems.sort(function(a,b){return ($(a).css('order') - $(b).css('order'))})];
            socialItems.remove();
            ulSocial.append(newSocialItems)
        }
        $('.social.quiz-share').hide();
            $('.close-button').hide();
        $('#close').on('click', function(event){
            event.preventDefault();
            $('.social.quiz-share').hide();
            $('.close-button').hide();
        });
        $('#share-on-btn').on('click',  function(){
            $('.social.quiz-share').show();
            $('.close-button').show();
        });
        $('#back-to-start-btn').on('click',  function(){
            localStorage.removeItem("ice-cream-quiz");
        });
    });
    
})

$(document).ready(function(){
    const imagePlaceholder = document.querySelector('.video-image-placeholder');
    const videoComponent = document.querySelector('.cmp-video-component__container');
    const videoContainer = document.querySelector('.video-container');

    if (!videoComponent) {
        return;
    }

    const autoplay = videoComponent.getAttribute('data-is-autoplay');
    const isAutoplay = Boolean(autoplay && autoplay !== 'false');

    function setVideo() {
        imagePlaceholder.classList.add('hidden');
        videoContainer.classList.remove('hidden');
        videoComponent.controls = false;
        
        let isPlaying = false;
        const playBtn = document.querySelector('.cmp-video-component__play-btn');

        if (isAutoplay) {
            videoComponent.play();
            isPlaying = true;
        } else {
            videoComponent.loop = false;

            playBtn.addEventListener('click', () => {
                if (!isPlaying) {
                    videoComponent.play();
                    playBtn.classList.add('pause');
                } else {
                    playBtn.classList.remove('pause');
                    videoComponent.pause();
                }
    
                isPlaying = !isPlaying;
            });
    
            videoComponent.addEventListener('ended', () => {
                playBtn.classList.remove('pause');
                isPlaying = !isPlaying;
            });
        }
    }

    videoComponent.addEventListener('loadeddata', setVideo);

    var loop = setInterval(() => {
        if (videoComponent.readyState >= 1) {
            clearInterval(loop);
            setVideo();
        }
    });
    
    videoComponent.addEventListener('error', (event) => {
        console.error('An error occurred while loading the video.');
        console.error('Error details:', event.target.error.code);
    });
});

(function () {
    "use strict";

    function handleFixedButtonPosition() {
        const fixedButton = document.getElementById("shops-online-order-cta");
        const footer = document.getElementsByClassName("cmp-footer")[0];

        if (!fixedButton || !footer) return;

        window.addEventListener("scroll", () =>
            updateButtonPosition(fixedButton, footer)
        );

        window.addEventListener("resize", () =>
            updateButtonPosition(fixedButton, footer)
        );

        updateButtonPosition(fixedButton, footer);
    }

    function updateButtonPosition(fixedButton, footer) {
        const distanceToFooter = footer.getBoundingClientRect().top - window.innerHeight;
        let bottom = "0px";
        let pos = "fixed";
        let top = "auto";

        if (distanceToFooter <= 0) {
            bottom = "auto";
            pos = "absolute";
            top = window.innerWidth <= 991 ? "-80px" : "-130px";
        }

        fixedButton.style.bottom = bottom;
        fixedButton.style.position = pos;
        fixedButton.style.top = top;
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            handleFixedButtonPosition
        );
    } else {
        handleFixedButtonPosition();
    }
})();

(function () {
    "use strict";

    function initializePopup() {
        let popupContainer = document.getElementById("pop-up-container");

        if (!popupContainer) return;

        const popupClone = popupContainer.cloneNode(true);

        if (popupContainer.parentNode) {
            popupContainer.parentNode.removeChild(popupContainer);
        }

        popupContainer = popupClone;

        const overlay = document.createElement("div");
        overlay.id = "modal-overlay";
        overlay.style.alignItems = "center";
        overlay.style.backgroundColor = "rgba(0, 0, 0, 0.7)";
        overlay.style.display = "flex";
        overlay.style.height = "100%";
        overlay.style.justifyContent = "center";
        overlay.style.left = "0";
        overlay.style.opacity = "0";
        overlay.style.position = "fixed";
        overlay.style.top = "0";
        overlay.style.transition = "opacity 0.3s ease";
        overlay.style.width = "100%";
        overlay.style.zIndex = "1999";

        let closeButton = popupContainer.querySelector(".popup-close");

        if (!closeButton) {
            closeButton = document.createElement("button");
            closeButton.textContent = "×";
            closeButton.classList.add("popup-close");
            popupContainer.appendChild(closeButton);
        }

        overlay.appendChild(popupContainer);

        function closePopup() {
            overlay.style.opacity = "0";

            setTimeout(() => {
                if (document.body.contains(overlay)) {
                    document.body.removeChild(overlay);
                }
                sessionStorage.setItem("popupShown", "true");
            }, 300);
        }

        closeButton.addEventListener("click", function (e) {
            e.preventDefault();
            e.stopPropagation();
            closePopup();
        });

        overlay.addEventListener("click", function (e) {
            if (e.target === overlay) {
                closePopup();
            }
        });

        const buttons = popupContainer.querySelectorAll(".cmp-button__btn");
        
        buttons.forEach((button) => {
            button.addEventListener("click", function (e) {
                if (!button.getAttribute("href")) {
                    e.preventDefault();
                }

                closePopup();
            });
        });

        if (!sessionStorage.getItem("popupShown")) {
            document.body.appendChild(overlay);

            setTimeout(() => {
                overlay.style.opacity = "1";
            }, 100);
        }
    }

    if (
        document.readyState === "complete" ||
        document.readyState === "interactive"
    ) {
        setTimeout(initializePopup, 1000);
    } else {
        window.addEventListener("DOMContentLoaded", function () {
            setTimeout(initializePopup, 1000);
        });
    }
})();

/** https://techdocs.searchdiscovery.com/adobe-solutions/adobe-launch/launch-extensions/data-layer-manager **/
window.appEventData = window.appEventData || [];

const PageTypes = {
    pagehome: 'Home',
    pageinterior: 'Generic Interior',
    pageproduct: 'Product Detail',
    searchresults: 'Search Results',
};

const SocialType = {
    facebook: 'Facebook',
    instagram: 'Instagram',
    twitter: 'Titter',
    pinterest: 'Pinterest'
}

const pageName = getPageNameWithColon(window.location.pathname);

$(document).ready(function () {
    window.appEventData.push({ event: 'DOM Ready' });
    $('.cmp-button__btn').on('click', trackCTA);
    trackSocialSharing();
    trackVideoStart();
    trackNavItemClick();
    trackForm();
    trackSearchClick();
    trackFilterSearch();
    trackSearchResultClick();
    sendWindowLoaded();
    trackWTBButton();

    $('form[data-type="franchise form"]  input[type="submit"]').click(function () {
        setTimeout(function () {
            var form = $('form[data-type="franchise form"]');
            if ($(form).find('.invalid-field').length > 0 || grecaptcha.getResponse() === '') {
                return;
            }
            $(document).trigger('franchisesubmit', [form.attr('data-type')]);
        }, 50);
    });

    var pageUrl = $('body').data('productpageurl');
    if (pageUrl.includes('contact-us') && $('form[data-type="contact us"]  button[type="submit"]').length == 0) {
        $('.cmp-button__btn').click(function (e) {
            $(document).trigger('formSubmit');
        });
    }
    $('form[data-type="contact us"]  button[type="submit"]').click(function () {
        setTimeout(function () {
            var form = $('form[data-type="contact us"]');
            if ($(form).find('.invalid-field').length > 0 || grecaptcha.getResponse() === '') {
                return;
            }

            var formFollowUp = form.find('[name="howWouldYouLikeToTouchWithUs"]').val();
            var formType = form.find('[name="question"]').val();
            $(document).trigger('formSubmit', [formType, formFollowUp]);
        }, 50);

    });

    $('form[data-type="contact us"] input[type="file"]').change(function () {

        var form = $('form[data-type="contact us"]');

        var formFollowUp = form.find('[name="howWouldYouLikeToTouchWithUs"]').val();

        var formType = form.find('[name="question"]').val();

        $(document).trigger('fileupload', [formType, formFollowUp]);

    });

    $('.upc-widget').click(function () {
        var checkExist = setInterval(function () {
            var txt = $("body").attr("data-productname");

            if (!txt || !txt.length) {
                return;
            }

            const eventObj = {
                event: 'filterclick',
                filter: {
                    product: {
                        name: txt
                    }
                },
                host: {
                    hostname: $("body").attr("data-brandname")
                }
            };

            window.appEventData.push(eventObj);
            clearInterval(checkExist);
        }, 100);
    });

    let isSearchFocused = 0;
    $('form').each(function () {
        const form = $(this);
        if (form.attr('data-type') === 'contact us') {
            var formType = form.find('[name="question"]').val();
            $(document).trigger('formInitiate', [formType]);
        } else if (form.attr('data-type') === 'franchise form') {
            $(document).trigger('formInitiate', ['franchise']);
        } else if (form.attr('data-type') === 'global search') {
            form.find('input').focus(function () {
                if (isSearchFocused === 0) {
                    $(document).trigger('formInitiate', ['global search']);
                    isSearchFocused = 1;
                }
            });
        }
    });
});

function trackCTA(e) {
    const target = e.target;
    if ($(target).attr('type') === 'submit') {
        return;
    }

    const buttonText = $(target).text();
    let buttonLink = '';
    if (target.tagName === 'SPAN' || target.tagName === 'DIV') {
        const buttonElm = $(target).parents('button');
        if (buttonElm.attr('type') === 'submit') {
            return;
        }

        const linkElm = $(target).parents('a');
        buttonLink = linkElm.attr('href');
    } else if (target.tagName === 'A') {
        buttonLink = $(target).attr('href');
    }

    const eventObj = {
        event: 'buttonClick',
        button: {
            buttonText: buttonText,
            buttonLink: buttonLink,
        },
    };

    window.appEventData.push(eventObj);
}

function trackSocialSharing() {
    $('nav.social a[title="Twitter"]').on('click', function () {
        const eventObj = {
            event: 'twittershare',
            page: {
                pageAttributes: {
                    pageURL: window.location.href,
                    pagePath: window.location.pathname,
                    previousPage: localStorage.previousPageTitle,
                    pageName: pageName,
                }
            },
            host: {
                hostname: window.location.hostname
            },
            social: {
                share: {
                    domainname: window.location.hostname,
                    name: SocialType.twitter
                }
            }
        };

        window.appEventData.push(eventObj);
    });
    $('nav.social a[title="Pinterest"]').on('click', function () {
        const eventObj = {
            event: 'pinterestshare',
            page: {
                pageAttributes: {
                    pageURL: window.location.href,
                    pagePath: window.location.pathname,
                    previousPage: localStorage.previousPageTitle,
                    pageName: pageName,
                }
            },
            host: {
                hostname: window.location.hostname
            },
            social: {
                share: {
                    domainname: window.location.hostname,
                    name: SocialType.pinterest
                }
            }
        };

        window.appEventData.push(eventObj);
    });

    $('nav.social a[title="Facebook"]').on('click', function () {
        const eventObj = {
            event: 'facebookshare',
            page: {
                pageAttributes: {
                    pageURL: window.location.href,
                    pagePath: window.location.pathname,
                    previousPage: localStorage.previousPageTitle,
                    pageName: pageName,
                }
            },
            host: {
                hostname: window.location.hostname
            },
            social: {
                share: {
                    domainname: window.location.hostname,
                    name: SocialType.facebook
                }
            }
        };

        window.appEventData.push(eventObj);
    });

    $('nav.social a[title="Instagram"]').on('click', function () {
        const eventObj = {
            event: 'instagramshare',
            page: {
                pageAttributes: {
                    pageURL: window.location.href,
                    pagePath: window.location.pathname,
                    previousPage: localStorage.previousPageTitle,
                    pageName: pageName,
                }
            },
            host: {
                hostname: window.location.hostname
            },
            social: {
                share: {
                    domainname: window.location.hostname,
                    name: SocialType.instagram
                }
            }
        };

        window.appEventData.push(eventObj);
    });
}

function trackVideoStart() {
    $(document).on('videoStart', function (e, videoName) {
        const eventObj = {
            event: 'videoStart',
            video: {
                videoName: videoName,
            },
        };

        window.appEventData.push(eventObj);
    });
}

function getPageNameWithColon(pathName) {
    return pathName.slice(1).replace(/\//gi, ':').replace('.html', '');
}

function trackNavItemClick() {
    $("nav.top-nav a").on('click', function () {
        const href = $(this).attr('href');
        if (href === undefined || href === '') {
            return;
        }
        const parser = document.createElement('a');
        parser.href = href;
        const pathName = parser.pathname.replace('.html', '');
        const language = $('.cmp-language-dropdown__items > .selected-language > a').text();
        const pageName = getPageNameWithColon(pathName);
        const pageURL = parser.origin + parser.pathname;
        const eventObj = {
            event: 'NavigationClick',
            nav: {
                clickAttributes: {
                    pagename: pageName,
                    pageURL: pageURL
                }
            },
            host: {
                hostname: window.location.hostname
            },
            language: {
                country: '',
                language: language,
            }
        };
        window.appEventData.push(eventObj);
    });
}

function trackForm() {
    addFormEventListener('formInitiate');
    addFormEventListener('formSubmit');
    addFormEventListener('fileupload');
    addFranchiseFormEventListener();
}

function addFranchiseFormEventListener() {
    $(document).on('franchisesubmit', function (e, formType) {
        const eventObj = {
            event: 'franchisesubmit',
            form: {
                formType: formType,
                formURL: window.location.origin + window.location.pathname,
            },
            page: {
                pageAttributes: {
                    previousPage: localStorage.previousPageTitle,
                    pageName: pageName,
                }
            },
            host: {
                hostname: window.location.hostname
            }
        };

        window.appEventData.push(eventObj);
    });
}

function addFormEventListener(event) {
    $(document).on(event, function (e, formType, formFollowup) {
        const eventObj = {
            event: event,
            form: {
                formType: formType,
                formFollowup: formFollowup
            },
            page: {
                pageAttributes: {
                    previousPage: localStorage.previousPageTitle,
                    pageName: pageName,
                }
            },
            host: {
                hostname: window.location.hostname
            }
        };

        window.appEventData.push(eventObj);
    });
}

function trackSearchClick() {
    $(document).on('searchClick', function (e, searchData) {
        const eventObj = {
            event: searchData.searchResult > 0 ? 'search' : 'nullSearch',
            search: {
                searchResults: searchData.searchResult,
                searchTerm: getSearchTerm(),
            },
            page: {
                pageAttributes: {
                    previousPage: localStorage.previousPageTitle,
                    pageName: pageName,
                }
            },
            host: {
                hostname: window.location.origin
            }
        }

        window.appEventData.push(eventObj);
    });
}

function trackFilterSearch() {
    $(document).on('filterSearch', function (e, filterValue) {
        const eventObj = {
            event: 'filterSearch',
            search: {
                searchfilterDetails: filterValue,
            },
        };

        window.appEventData.push(eventObj);
    });
}

function trackSearchResultClick() {
    $(document).on('searchresultClick', function (e, link) {
        const eventObj = {
            event: 'searchresultClick',
            search: {
                searchresultLink: link,
                searchresultlinkDepth: link.split('/').length - 1,
            },
            page: {
                pageAttributes: {
                    previousPage: localStorage.previousPageTitle,
                    pageName: pageName,
                }
            },
            host: {
                hostname: window.location.origin
            }
        };
        window.appEventData.push(eventObj);
    });
}

function sendWindowLoaded() {
    $(document).ready(function () {
        const pageURL = window.location.origin + window.location.pathname;
        const pagePath = window.location.pathname;
        const language = $('.cmp-language-dropdown__items > .selected-language > a').text();
        window.appEventData.push({
            event: 'Window Loaded',
            page: {
                pageAttributes: {
                    pageName: pageName,
                    pageURL: pageURL,
                    pagePath: pagePath,
                    previousPage: localStorage.previousPageTitle
                }
            },
            host: {
                hostname: $("body").attr("data-brandname")
            },
            language: {
                language: language, country: ''
            },
        });
    });
}

function bvWARTracking() {
    window.appEventData.push({
        event: 'ReviewStart',
        review: {
            product: {
                pageName: pageName,
                pageURL: window.location.origin + window.location.pathname
            }
        },
        page: {
            pageAttributes: {
                pagePath: window.location.pathname,
                pageName: pageName,
            }
        },
        host: {
            hostname: window.location.hostname
        }
    });
}

function bvReviewCompleteTracking() {
    var tasteStars = getSelectedStar('.bv-fieldset-rating_Taste-group');
    //  var qualityStars = getSelectedStar('.bv-fieldset-rating_Quality-group');
    var textureStars = getSelectedStar('.bv-fieldset-rating_Texture-group');
    var promoteScore = $('.bv-fieldset-netpromoterscore .bv-netpromoterscore-input:checked').attr('value');
    window.appEventData.push({
        event: 'ReviewComplete',
        review: {
            product: {
                pageName: pageName,
                pageURL: window.location.origin + window.location.pathname,
                taste: {
                    starrating: tasteStars,
                    creamrating: textureStars
                },
                friend: {
                    recommendation: promoteScore
                }
            }
        },
        page: {
            pageAttributes: {
                pagePath: window.location.pathname,
                pageName: pageName,
            }
        },
        host: {
            hostname: window.location.hostname
        }
    });
}

$(window).click(function (e) {
    var ele = e.target;
    if ($(ele).attr('id') === 'WAR' || $(ele).hasClass('bv-write-review')) {
        bvWARTracking();
    }
    if ($(ele).attr('name') === 'bv-submit-button') {
        if ($('.bv-mbox-wrapper').find('[aria-invalid="true"]').length === 0) {
            bvReviewCompleteTracking();
        }
    }
    if ($(ele).hasClass("bv-radio-wrapper-label") && $(ele).attr("id") && $(ele).attr("id").includes("bv-radio-netpromoterscore")) {
        var arr = $(ele).attr('id').split('-');
        bvPromoteTracking(arr);
    }
});

function getSelectedStar(typeSelector) {
    var $ele = $(typeSelector).find('.bv-rating-link[type="radio"][aria-checked="true"]');
    if ($ele && $ele.attr("id")) {
        var arr = $ele.attr('id').split('-');
        return arr[arr.length - 1];
    }
}

function bvPromoteTracking(arr) {
    var tasteStars = getSelectedStar('.bv-fieldset-rating_Taste-group');
    var textureStars = getSelectedStar('.bv-fieldset-rating_Texture-group');
    if (arr && arr.length === 0) {
        return;
    }
    var promoteScore = arr[arr.length - 2];
    window.appEventData.push({
        event: 'ReferFriend',
        review: {
            number: {
                selected: promoteScore
            },
            product: {
                pageName: pageName,
                pageURL: window.location.origin + window.location.pathname,
                taste: {
                    starrating: tasteStars,
                    creamrating: textureStars
                },
                friend: {
                    recommendation: promoteScore
                }
            }
        },
        page: {
            pageAttributes: {
                pagePath: window.location.pathname,
                pageName: pageName,
            }
        },
        host: {
            hostname: window.location.hostname
        }
    });
}

function getSearchTerm() {
    var searchQuery = new URLSearchParams(window.location.search);
    return searchQuery.get('q' || '');
}

function trackWTBButton() {
    $('.upc-widget').on('click', function () {
        const eventObj = {
            event: 'WTBclick',
            page: {
                pageAttributes: {
                    previousPage: localStorage.previousPageTitle,
                    pageName: pageName
                }
            },
            host: {
                hostname: window.location.hostname
            }
        };
        window.appEventData.push(eventObj);
    });
}
$(document).ready(function () {
    if (!$('body').attr('class').includes("product-detail-page")) {
        return;
    }

    $('.upc-widget').click(function () {
        var txt = $('h2.ps-product-name');

        if (!txt || !txt.length) {
            return;
        }

        var checkExist = setInterval(function() {
            window.bvCallback = function (BV) {
                BV.pixel.trackConversion({
                    "type" : "Find a Store"
                });
            };

            clearInterval(checkExist);
        }, 100);
    });

    $('.cmp-button__btn[href*="find-a-shop"]').on('click', function() {
        window.bvCallback = function (BV) {
            BV.pixel.trackConversion({
                "type" : "Where to Buy"
            });
        };
    });
});