// The attributes that make a help option work when tapped.
export const helpAttrs = (o, id) => `data-a="${o.act}" data-id="${id}"${o.k ? ` data-k="${o.k}"` : ''}${o.h ? ` data-h="${o.h}"` : ''}${o.way ? ` data-way="${o.way}"` : ''}`;
