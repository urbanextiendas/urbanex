// Public catalog search shared by Urbanex directory views.
const normalize = value => String(value ?? '').normalize('NFD')
    .replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const fields = (row, keys) => keys.map(key => row?.[key]).filter(value =>
    typeof value === 'string' || typeof value === 'number'
).join(' ');

const businessKeys = ['name', 'description', 'address', 'city', 'province', 'canton', 'parish',
    'phone', 'whatsapp', 'website', 'category_name', 'subcategory_name'];
const detailKeys = ['name', 'title', 'description', 'details', 'category', 'brand', 'sku', 'price'];
const sources = [
    ['urbanex_public_business_products', 'is_active'],
    ['urbanex_public_products', 'is_available'],
    ['urbanex_public_promotions', 'is_active']
];

export function createCatalogSearch(client) {
    let details = new Map();
    let ready;
    const key = row => String(row.business_id ?? row.id ?? '');
    const text = row => normalize(fields(row, detailKeys));
    const tokenize = query => normalize(query).split(' ').filter(Boolean);
    const matches = (haystack, words) => words.every(word => haystack.includes(word));

    async function fetchSource(table, flag) {
        const rows = [];
        const pageSize = 200;
        for (let offset = 0; ; offset += pageSize) {
            const { data, error } = await client.from(table).select('*').eq(flag, true)
                .order('id').range(offset, offset + pageSize - 1);
            if (error) throw error;
            rows.push(...data);
            if (data.length < pageSize) return rows;
        }
    }

    function prepare() {
        if (!ready) ready = Promise.allSettled(sources.map(source => fetchSource(...source))).then(results => {
            const indexed = new Map();
            for (const result of results) {
                if (result.status !== 'fulfilled') continue;
                for (const row of result.value) {
                    const id = key(row);
                    if (!id) continue;
                    const entries = indexed.get(id) || [];
                    entries.push(row);
                    indexed.set(id, entries);
                }
            }
            details = indexed;
            const complete = results.every(result => result.status === 'fulfilled');
            if (!complete) ready = undefined;
            return complete;
        });
        return ready;
    }

    function matchesBusiness(row, query, extra = []) {
        const words = tokenize(query);
        if (!words.length) return true;
        const base = normalize([fields(row, businessKeys), row.categories?.name, row.subcategories?.name, ...extra].join(' '));
        return matches(base, words) || (details.get(key(row)) || []).some(entry => matches(base + ' ' + text(entry), words));
    }
    return { prepare, matchesBusiness };
}

