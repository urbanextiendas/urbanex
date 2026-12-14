import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { mountGlobalSearch } from '../assets/js/urbanex-global-search.js';

const SUPABASE_URL = 'https://vrnnlyjwenupkaetaogw.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_ftfKaU4gg1csyZ0fGXW2Og_YOOLt9G7';
import { createCatalogSearch } from '../assets/js/urbanex-catalog-search.js';
import { groupBusinessLocations, loadBusinessLocations } from '../assets/js/urbanex-business-locations.js';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
await loadBusinessLocations(supabase);
const catalogSearch = createCatalogSearch(supabase);

const ROOT_IMAGES = {
    'alojamiento': 'Turismo.png',
    'comercio': 'Comercio.png',
    'comida y bebida': 'Gastronomía.png',
    'entretenimiento': 'Boulevard.png',
    'salud y bienestar': 'Salud.png',
    'servicios': 'Boulevard.png'
};

let categories = [];
let allBusinesses = [];
let currentRoot = null;
let currentSub = null;
let businessesHere = [];
let textFilter = '';

const $ = id => document.getElementById(id);

const norm = value =>
    String(value || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ');

const esc = value =>
    String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

const num = value => {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
};

function queryValue(name) {
    return new URLSearchParams(location.search).get(name);
}

function isRootCategory(category) {
    return category.parent_id === null ||
           category.parent_id === undefined ||
           category.parent_id === '';
}

function resolveCategory(parameter, rootOnly = false) {
    if (!parameter) return null;

    const id = num(parameter);
    const pool = rootOnly
        ? categories.filter(isRootCategory)
        : categories;

    if (id !== null) {
        const byId = pool.find(category => num(category.id) === id);
        if (byId) return byId;
    }

    const target = norm(parameter);
    return pool.find(category => norm(category.name) === target) ||
           pool.find(category => {
               const name = norm(category.name);
               return name.includes(target) || target.includes(name);
           }) ||
           null;
}

function assetUrl(value) {
    const source = String(value || '').trim();
    if (!source) return '';

    if (/^https?:\/\//i.test(source) || /^data:/i.test(source)) {
        return source;
    }

    if (source.startsWith('/')) {
        return '..' + source;
    }

    return '../' + source.replace(/^\.\//, '');
}

function logoOf(business) {
    return assetUrl(
        business.logo_url ||
        business.logo ||
        business.logo_image ||
        business.logo_path ||
        business.image_url ||
        business.cover_image ||
        business.banner_image ||
        ''
    );
}

function businessMatchesSub(business) {
    const subId = num(currentSub?.id);

    return subId !== null &&
        (
            num(business.subcategory_id) === subId ||
            num(business.category_id) === subId
        );
}

function isFeatured(business) {
    return business.is_featured === true ||
           business.is_featured === 1 ||
           String(business.is_featured).toLowerCase() === 'true';
}

function statusText(business) {
    if (typeof business.is_open === 'boolean') {
        return business.is_open ? 'Abierto' : 'Cerrado';
    }

    if (typeof business.open_now === 'boolean') {
        return business.open_now ? 'Abierto' : 'Cerrado';
    }

    return 'Disponible';
}

function businessLink(business) {
    if (business.slug) {
        return '../business/?slug=' +
            encodeURIComponent(business.slug);
    }

    if (business.id !== null && business.id !== undefined) {
        return '../business/?id=' +
            encodeURIComponent(business.id);
    }

    return '#';
}

function rootBackground() {
    const imagenes = {
        grande: {
            dia: '../imagenes/boulevard/Boul_mañana.png',
            tarde: '../imagenes/boulevard/Boul_tarde.png',
            noche: '../imagenes/boulevard/Boul_noche.png'
        },
        mediana: {
            dia: '../imagenes/boulevard/Boul_mañana.png',
            tarde: '../imagenes/boulevard/Boul_tarde.png',
            noche: '../imagenes/boulevard/Boul_noche.png'
        },
        pequena: {
            dia: '../imagenes/boulevard/Boul_mañana-Celular.png',
            tarde: '../imagenes/boulevard/Boul_tarde-Celular.png',
            noche: '../imagenes/boulevard/Boul_noche-Celular.png'
        }
    };

    const mediaGrande = window.matchMedia('(min-width: 1025px)');
    const mediaMediana = window.matchMedia('(min-width: 721px) and (max-width: 1024px)');

    const parts = new Intl.DateTimeFormat('es-EC', {
        timeZone: 'America/Guayaquil',
        hour: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(new Date());

    const hourPart = parts.find(part => part.type === 'hour');
    const hour = hourPart ? Number(hourPart.value) : new Date().getHours();
    const period = hour >= 7 && hour < 13 ? 'dia' : (hour >= 13 && hour < 19 ? 'tarde' : 'noche');
    const type = mediaGrande.matches ? 'grande' : (mediaMediana.matches ? 'mediana' : 'pequena');

    return imagenes[type][period];
}

function filteredBusinesses() {
    let list = [...businessesHere];

    if (textFilter) list = list.filter(business => catalogSearch.matchesBusiness(business, textFilter));

    const sort = $('sortBusiness').value;

    if (sort === 'name') {
        list.sort((a, b) =>
            String(a.name || '').localeCompare(
                String(b.name || ''),
                'es'
            )
        );
    } else {
        list.sort((a, b) =>
            Number(isFeatured(b)) -
            Number(isFeatured(a))
        );
    }

    return groupBusinessLocations(list);
}

function coverOf(business) {
    return assetUrl(
        business.cover_image ||
        business.banner_image ||
        business.image_url ||
        business.logo_url ||
        business.logo ||
        ''
    );
}

function cardHtml(business) {
    const logo = logoOf(business);
    const icon = esc(currentSub.icon || '🏪');
    const logoHtml = logo
        ? `<img class="ux-company-logo-img" src="${esc(logo)}"
                alt="Logo de ${esc(business.name || 'negocio')}"
                loading="lazy">`
        : `<div class="ux-company-logo-placeholder">${icon}</div>`;
    const featured = isFeatured(business)
        ? '<span class="ux-company-featured">Destacado</span>'
        : '';
    const status = statusText(business);
    const address = business.address
        ? esc(business.address)
        : esc(business.city || 'Loja, Ecuador');
    const description = esc(
        business.description ||
        business.short_description ||
        `Negocio especializado en ${currentSub.name}.`
    );
    const city = esc(business.city || 'Loja');

    return `
        <a class="ux-card" href="${esc(businessLink(business))}"
            aria-label="Ver negocio ${esc(business.name || 'Urbanex')}">
            <div class="ux-company-head">
                <div class="ux-company-logo">${logoHtml}</div>
                <div class="ux-company-title">
                    <div class="ux-company-category">${icon} ${esc(currentSub.name)}</div>
                    <h3>${esc(business.name || 'Negocio')}</h3>
                    ${featured}
                </div>
            </div>
            <div class="ux-card-body">
                <p class="ux-company-description">${description}</p>
                <div class="ux-company-meta">
                    <div class="ux-company-location">
                        <span class="ux-meta-icon" aria-hidden="true">⌖</span>
                        <span><small>Ubicación</small>${address}</span>
                    </div>
                    <div class="ux-company-city">
                        <span class="ux-meta-icon" aria-hidden="true">⌂</span>
                        <span><small>Ciudad</small>${city}</span>
                    </div>
                </div>
                <div class="ux-card-bottom">
                    <span class="ux-badge"><i></i>${esc(status)}</span>
                    <span class="ux-card-cta">Conocer empresa <b>→</b></span>
                </div>
            </div>
        </a>
    `;
}

function renderBusinesses() {
    const list = filteredBusinesses();

    $('businessCount').textContent =
        `${list.length} negocio${list.length === 1 ? '' : 's'} ` +
        `encontrado${list.length === 1 ? '' : 's'}`;

    if (!list.length) {
        $('businessGrid').innerHTML = `
            <div class="ux-empty">
                No hay empresas registradas en
                ${esc(currentSub.name)} por ahora.<br>
                Cuando se registren con esta
                subcategoría, aparecerán aquí.
            </div>
        `;
        return;
    }

    $('businessGrid').innerHTML =
        list.map(cardHtml).join('');
}

function renderFeatured() {
    const featured = groupBusinessLocations(businessesHere.filter(isFeatured));

    $('featuredCount').textContent =
        `${featured.length} destacado` +
        `${featured.length === 1 ? '' : 's'} encontrado` +
        `${featured.length === 1 ? '' : 's'}`;

    if (!featured.length) {
        $('featuredList').innerHTML = `
            <div class="ux-note">
                No hay negocios destacados en esta
                sección por ahora.
            </div>
        `;
        return;
    }

    $('featuredList').innerHTML = featured.map(business => {
        const logo = logoOf(business);

        const logoHtml = logo
            ? `<img src="${esc(logo)}"
                    alt="${esc(business.name)}"
                    loading="lazy">`
            : esc(currentSub.icon || '🏪');

        return `
            <a class="ux-mini"
               href="${esc(businessLink(business))}">
                <div class="ux-mini-logo">${logoHtml}</div>
                <div class="ux-mini-body">
                    <strong>${esc(business.name || 'Negocio')}</strong>
                    <span>${esc(currentSub.name)} · Destacado</span>
                    <small>★ — Sin reseñas</small>
                </div>
            </a>
        `;
    }).join('');
}

function renderAll() {
    renderBusinesses();
    renderFeatured();
}

function showLoadError(message) {
    $('businessGrid').innerHTML =
        `<div class="ux-empty">${esc(message)}</div>`;

    $('featuredList').innerHTML =
        `<div class="ux-note">No hay destacados para mostrar.</div>`;
}

async function boot() {
    const rootParameter = queryValue('categoria');
    const subParameter = queryValue('subcategoria');

    if (!rootParameter || !subParameter) {
        window.location.replace('../boulevard.html');
        return;
    }

    const [categoriesResult, businessesResult] = await Promise.all([
        supabase
            .from('urbanex_public_categories')
            .select('*')
            .eq('is_active', true)
            .order('sort_order', { ascending: true })
            .order('name', { ascending: true }),

        supabase
            .from('urbanex_catalog_recovery')
            .select('*')
            .eq('is_active', true)
    ]);

    if (categoriesResult.error) {
        console.error(categoriesResult.error);
        showLoadError('No se pudieron cargar las categorías.');
        return;
    }

    if (businessesResult.error) {
        console.error(businessesResult.error);
        showLoadError('No se pudieron cargar los negocios.');
        return;
    }

    categories = categoriesResult.data || [];
    allBusinesses = (businessesResult.data || [])
        .filter(business => business.is_active !== false)
        .filter(business =>
            !window.UrbanexLocation || window.UrbanexLocation.matchesBusiness(business)
        );

    currentRoot = resolveCategory(rootParameter, true);
    currentSub = resolveCategory(subParameter, false);

    if (
        !currentRoot ||
        !currentSub ||
        num(currentSub.parent_id) !== num(currentRoot.id)
    ) {
        showLoadError(
            'La categoría o subcategoría no existe, está inactiva ' +
            'o no corresponde a la relación indicada.'
        );
        return;
    }

    businessesHere = allBusinesses.filter(businessMatchesSub);

    document.title = `Urbanex - ${currentSub.name}`;

    document.documentElement.style.setProperty(
        '--page-bg',
        `url("${rootBackground()}")`
    );

    $('pageTitle').textContent =
        String(currentSub.name || 'Subcategoría').toUpperCase();

    $('searchInput').placeholder =
        `Buscar en ${currentSub.name}...`;

    $('panelTitle').textContent =
        `Negocios en ${currentSub.name}`;

    const categoryUrl =
        `index.html?categoria=${encodeURIComponent(currentRoot.id)}`;

    document.querySelector('.brand-box').href = categoryUrl;
    $('backLink').href = categoryUrl;
    $('backLink').textContent = `Volver a ${currentRoot.name}`;

    renderAll();
}

mountGlobalSearch(supabase, { input: document.getElementById('searchInput'), panel: document.getElementById('searchResults'), trigger: document.getElementById('searchButton'), profile: '../business/' });

$('panelSearch').addEventListener('input', event => {
    textFilter = event.target.value;
    if (textFilter) catalogSearch.prepare().then(renderAll);
    renderBusinesses();
});

$('sortBusiness').addEventListener('change', renderBusinesses);

const urbanexSubcategoryMediaGrande = window.matchMedia('(min-width: 1025px)');
const urbanexSubcategoryMediaMediana = window.matchMedia('(min-width: 721px) and (max-width: 1024px)');
const urbanexSubcategoryMediaPequena = window.matchMedia('(max-width: 720px)');

function updateUrbanexSubcategoryBackground() {
    document.documentElement.style.setProperty('--page-bg', `url("${rootBackground()}")`);
}

setInterval(updateUrbanexSubcategoryBackground, 60000);
[
    urbanexSubcategoryMediaGrande,
    urbanexSubcategoryMediaMediana,
    urbanexSubcategoryMediaPequena
].forEach(media => {
    if (media.addEventListener) media.addEventListener('change', updateUrbanexSubcategoryBackground);
    else if (media.addListener) media.addListener(updateUrbanexSubcategoryBackground);
});

boot();


