import { createCatalogSearch } from './urbanex-catalog-search.js';
import { groupBusinessLocations, loadBusinessLocations } from './urbanex-business-locations.js';

export function mountGlobalSearch(client, { input, panel, trigger, profile }) {
    if (!input || !panel) return;
    const wrapper = input.closest('.search-wrapper') || input.parentElement;
    const catalog = createCatalogSearch(client);
    let ready, timer, version = 0;
    input.placeholder = '¿Qué producto o servicio busca?';
    trigger?.setAttribute('role', 'button');
    trigger?.setAttribute('tabindex', '0');

    function present(text) {
        panel.replaceChildren();
        panel.style.display = 'block';
        panel.classList.add('active');
        if (!text) return;
        const status = document.createElement('div');
        status.className = 'search-results-status';
        status.textContent = text;
        panel.append(status);
    }

    function close() {
        clearTimeout(timer);
        version++;
        panel.style.display = 'none';
        panel.classList.remove('active');
    }

    async function load() {
        const rows = [];
        const size = 200;
        for (let offset = 0; ; offset += size) {
            const { data, error } = await client.from('urbanex_catalog_recovery')
                .select('id,slug,name,description,address,city,province,phone,whatsapp,website,categories,subcategories')
                .eq('is_active',true).order('id').range(offset,offset+size-1);
            if (error) throw error;
            rows.push(...data);
            if (data.length < size) return rows;
        }
    }

    async function search(value, request) {
        try {
            if (!ready) ready = load().catch(error => { ready = undefined; throw error; });
            const [rows, complete] = await Promise.all([ready,catalog.prepare(),loadBusinessLocations(client)]);
            if (request !== version) return;
            const results = groupBusinessLocations(rows.filter(row => row.slug && catalog.matchesBusiness(row,value)));
            if (!results.length) {
                present(complete ? 'Sin resultados para «' + value + '».' : 'No se pudo completar la búsqueda. Intente nuevamente.');
                return;
            }
            present();
            for (const row of results) {
                const link = document.createElement('a');
                link.className = 'search-result-item';
                link.href = profile + '?slug=' + encodeURIComponent(row.slug);
                const title = document.createElement('div');
                title.className = 'search-result-title';
                title.textContent = row.name;
                const path = document.createElement('div');
                path.className = 'search-result-path';
                path.textContent = [row.categories?.name,row.subcategories?.name,row.city].filter(Boolean).join(' · ');
                link.append(title,path);
                panel.append(link);
            }
        } catch {
            if (request === version) present('No se pudo cargar el catálogo. Intente nuevamente.');
        }
    }

    function schedule(delay) {
        close();
        const value = input.value.trim();
        if (!value) return;
        present('Buscando en todo Urbanex…');
        const request = version;
        timer = setTimeout(() => search(value,request),delay);
    }

    input.addEventListener('input', () => schedule(250));
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); schedule(0); }
    });
    trigger?.addEventListener('click', () => schedule(0));
    trigger?.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); schedule(0); }
    });
    document.addEventListener('click', event => { if (!wrapper.contains(event.target)) close(); });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
    if (input.value.trim()) schedule(0);
}

