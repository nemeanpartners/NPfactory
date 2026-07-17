import React, { useState, useEffect, useMemo } from "react";
import { collection, query, orderBy, limit, getDocs } from "firebase/firestore";
import { db } from "../../firebase";
import { Package, Search, Plus, Filter, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function InventoryView() {
  const [orders, setOrders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const q = query(collection(db, "parts_orders"), orderBy("createdAt", "desc"), limit(500));
        const snap = await getDocs(q);
        setOrders(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      } catch (e) {
        console.error(e);
      } finally {
        setIsLoading(false);
      }
    };
    fetchOrders();
  }, []);

  const filteredOrders = useMemo(() => {
     if (!searchQuery.trim()) return orders;
     const lowerQ = searchQuery.toLowerCase();
     return orders.filter(o => 
       (String(o.partName || "")).toLowerCase().includes(lowerQ) ||
       (String(o.customerName || "")).toLowerCase().includes(lowerQ) ||
       (String(o.ticketNumber || "")).toLowerCase().includes(lowerQ) ||
       (String(o.supplier || "")).toLowerCase().includes(lowerQ) ||
       (String(o.status || "")).toLowerCase().includes(lowerQ)
     );
  }, [orders, searchQuery]);

  if (isLoading) {
    return <div className="p-8 flex justify-center items-center h-full text-zinc-500">Loading parts orders...</div>;
  }

  return (
    <div className="flex flex-col h-full w-full bg-zinc-50/50">
      <div className="px-4 md:px-8 py-4 md:py-6 border-b border-zinc-200 bg-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shrink-0">
        <div>
           <h1 className="text-xl md:text-2xl font-bold tracking-tight text-zinc-900">Parts & Inventory</h1>
           <p className="text-zinc-500 text-sm mt-1">Track ordered parts and inventory status</p>
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto">
          <Button variant="outline" className="border-zinc-200 hidden md:flex">
             <Filter className="w-4 h-4 mr-2 text-zinc-500" /> Filter
          </Button>
          <Button className="bg-zinc-900 text-white shadow-sm border border-zinc-800 flex-1 md:flex-none">
             <Plus className="w-4 h-4 mr-2" /> Order Part
          </Button>
        </div>
      </div>
      
      <div className="p-4 md:p-8 flex-1 overflow-auto pb-20 md:pb-8">
        <div className="max-w-6xl mx-auto bg-white border border-zinc-200 shadow-sm rounded-2xl overflow-hidden">
           
           {/* Search Box */}
           <div className="p-4 border-b border-zinc-100 flex items-center bg-zinc-50/30">
             <Search className="w-4 h-4 text-zinc-400 mr-2" />
             <input 
               type="text" 
               placeholder="Search by part name, customer, ticket, or supplier..." 
               className="flex-1 outline-none text-sm bg-transparent"
               value={searchQuery}
               onChange={(e) => setSearchQuery(e.target.value)}
             />
           </div>

           {/* List */}
           <div className="divide-y divide-zinc-100">
             {filteredOrders.map((o) => (
                <div key={o.id} className="p-5 flex items-start md:items-center justify-between hover:bg-zinc-50 transition-colors cursor-pointer group flex-col md:flex-row gap-4 md:gap-0">
                   <div className="flex items-start gap-4 w-full md:w-auto">
                      <div className="w-10 h-10 rounded-xl bg-zinc-50 border border-zinc-200 flex items-center justify-center text-zinc-500 shrink-0 group-hover:bg-white transition-colors shadow-sm">
                         <Package className="w-5 h-5" />
                      </div>
                      <div>
                         <p className="font-bold text-zinc-900 text-sm">{o.partName || "Unknown Part"}</p>
                         <div className="flex items-center gap-3 mt-1.5 text-xs text-zinc-500">
                            {o.ticketNumber && <span className="font-mono bg-zinc-100 border border-zinc-200 px-1.5 py-0.5 rounded text-zinc-700 font-medium tracking-tight">#{o.ticketNumber}</span>}
                            <span>{o.customerName || 'No Customer'}</span>
                         </div>
                      </div>
                   </div>
                   
                   <div className="flex items-center justify-between md:justify-end gap-6 text-sm w-full md:w-auto pl-14 md:pl-0">
                      <div className="text-left md:text-right">
                         <p className="text-zinc-900 font-semibold">{o.supplier || "N/A"}</p>
                         <p className="text-xs text-zinc-500 font-medium">Supplier</p>
                      </div>
                      <Badge className={`uppercase tracking-wide font-bold text-xs shadow-sm ${
                        o.status === 'received' ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border-none' :
                        o.status === 'ordered' ? 'bg-blue-100 hover:bg-blue-200 text-blue-800 border-none' :
                        o.status === 'cancelled' ? 'bg-red-100 hover:bg-red-200 text-red-800 border-none' :
                        'bg-zinc-100 hover:bg-zinc-200 text-zinc-800 border-zinc-200'
                      }`}>
                        {o.status || 'needs ordering'}
                      </Badge>
                   </div>
                </div>
             ))}
             {filteredOrders.length === 0 && (
                <div className="p-12 text-center text-zinc-400 flex flex-col items-center">
                   <Package className="w-10 h-10 mb-3 opacity-20" />
                   <p className="font-medium text-sm">No parts orders found.</p>
                </div>
             )}
           </div>
        </div>
      </div>
    </div>
  );
}
