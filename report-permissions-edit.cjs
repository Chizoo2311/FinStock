const fs = require('fs');
const parser = require('./client/node_modules/@babel/parser');
function edit(file, plan) {
  let s = fs.readFileSync(file).toString('latin1');
  const ast = parser.parse(s, { sourceType: 'module', plugins: ['jsx'] });
  const nodes=[];
  function walk(n, parent) { if(!n || typeof n !== 'object')return; if(n.type)nodes.push({n,parent}); for(const [k,v] of Object.entries(n)){if(k==='loc')continue; if(Array.isArray(v))v.forEach(x=>walk(x,n));else if(v?.type)walk(v,n);} }
  walk(ast);
  const changes=[];
  const byClass = cls => nodes.filter(({n})=> n.type==='JSXElement' && n.openingElement.attributes.some(a=>a.name?.name==='className' && a.value?.value?.split(' ').includes(cls)));
  const section = text => nodes.filter(({n})=>n.type==='JSXElement' && ['section','details'].includes(n.openingElement.name.name) && s.slice(n.start,n.end).includes(text)).sort((a,b)=>(a.n.end-a.n.start)-(b.n.end-b.n.start))[0];
  function wrap(entry, condition) { if(!entry)throw Error('Missing node '+condition); const {n,parent}=entry;
    const jsxChild = ['JSXElement','JSXFragment'].includes(parent.type);
    changes.push([n.start,n.start,jsxChild ? `{${condition} && (` : `(${condition} && (`]);
    changes.push([n.end,n.end,jsxChild ? ')}' : '))']);
  }
  plan({byClass,section,wrap,changes,s,nodes});
  changes.sort((a,b)=>b[0]-a[0]).forEach(([a,b,t])=>{s=s.slice(0,a)+t+s.slice(b);});
  fs.writeFileSync(file,Buffer.from(s,'latin1'));
}
edit('client/src/pages/owner/Inventory/InventorySummary.jsx',({byClass,section,wrap})=>{
  wrap(byClass('inventory-overview-cards')[0],'access.overview');
  wrap(byClass('inventory-summary-export')[0],'access.export');
  wrap(byClass('inventory-snapshot-charts')[0],'access.category || access.health');
  wrap(section('<h3>Inventory by Category'),'access.category');
  wrap(section('<h3>Inventory Health'),'access.health');
  wrap(byClass('inventory-period-heading')[0],'access.movement || access.procurement');
  wrap(section('<h3>Stock Movement Trend'),'access.movement');
  wrap(section('<h3>Products Requiring Attention'),'access.attention');
  wrap(section('<h3>Procurement overview'),'access.procurement');
  wrap(byClass('inventory-extra-details')[0],'access.highlights');
});
edit('client/src/pages/owner/Sales/SalesReport.jsx',({byClass,section,wrap})=>{
  wrap(byClass('sales-overview-cards')[0],'access.overview');
  wrap(byClass('sales-summary-export')[0],'access.export');
  wrap(section('<h3>Net Sales Trend'),'access.trend');
  wrap(section('<h3>Sales by Category'),'access.category');
  wrap(section('<h3>Recent Transactions'),'access.transactions');
  wrap(section('<h3>Replacements &amp; Exchanges'),'access.replacements || access.reasons || access.replacementRecords');
  wrap(byClass('replacement-kpi-grid')[0],'access.replacements');
  wrap(byClass('replacement-reasons-panel')[0],'access.reasons');
  wrap(section('<summary>View replacement and exchange records'),'access.replacementRecords');
  wrap(section('<h3>Cash overview'),'access.cash || access.cashRecords');
  wrap(byClass('cash-reconciliation-kpis')[0],'access.cash');
  wrap(byClass('cash-reconciliation-panel')[0],'access.cash');
  wrap(section('<summary>View cash adjustment records'),'access.cashRecords');
  wrap(byClass('sales-product-highlights')[0],'access.highlights');
});
edit('client/src/pages/owner/Inventory/Inventory&Reports.jsx',({byClass,wrap})=>wrap(byClass('smart-insights-section')[0],'access.insights'));
