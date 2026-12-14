const groupsBySlug = new Map();
export async function loadBusinessLocations(client) {
    try {
        const {data,error} = await client.from('urbanex_public_location_groups').select('*');
        if (error) return;
        const groups = new Map();
        for (const row of data || []) {
            if (!groups.has(row.principal_slug)) groups.set(row.principal_slug,{name:row.principal_name,slugs:[row.principal_slug],labels:{}});
            const group = groups.get(row.principal_slug);
            group.slugs.push(row.location_slug);
            group.labels[row.location_slug] = row.location_label;
        }
        for (const group of groups.values()) for (const slug of group.slugs) groupsBySlug.set(slug,group);
    } catch { /* Keep the regular catalogue available. */ }
}
export function getBusinessLocations(slug) { return groupsBySlug.get(slug) || null; }
export function groupBusinessLocations(businesses) {
    const groups = new Map();
    for (const item of businesses) {
        const group = getBusinessLocations(item.slug);
        if (!group) continue;
        if (!groups.has(group)) groups.set(group, []);
        groups.get(group).push(item);
    }
    return businesses.flatMap(item => {
        const group = getBusinessLocations(item.slug);
        const entries = groups.get(group);
        if (!entries || entries.length < 2) return [item];
        if (entries[0] !== item) return [];
        const principal = entries.find(entry => entry.slug === group.slugs[0]) || item;
        return [{...principal,name:group.name.replace(/s*[-–—]s*[^-–—]+$/, '')}];
    });
}
