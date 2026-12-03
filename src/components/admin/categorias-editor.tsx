"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { useDB } from "@/lib/store";
import { Button, Dialog, Field, IconButton, Input, Select } from "@/components/comun/ui";

type Accion = { tipo: "renombrar"; cat: string } | { tipo: "borrar"; cat: string } | null;

const igual = (a: string, b: string) => a.localeCompare(b, "es", { sensitivity: "base" }) === 0;

/**
 * Categorías del catálogo. Los cambios se guardan al momento (no esperan al botón de Ajustes)
 * porque también tocan los artículos: al cambiar el nombre o borrar una categoría, sus artículos
 * pasan a la nueva.
 */
export function CategoriasEditor() {
  const categories = useDB((s) => s.settings.categories);
  const products = useDB((s) => s.products);
  const updateSettings = useDB((s) => s.updateSettings);
  const bulkUpdateProducts = useDB((s) => s.bulkUpdateProducts);

  const [nueva, setNueva] = useState("");
  const [accion, setAccion] = useState<Accion>(null);
  const [nombre, setNombre] = useState("");
  const [destino, setDestino] = useState("");

  // Incluye las que quedaron solo en artículos (por ejemplo, de una importación) para poder corregirlas.
  const lista = useMemo(() => {
    const count = new Map<string, number>();
    for (const p of products) if (p.category) count.set(p.category, (count.get(p.category) ?? 0) + 1);
    const extras = [...count.keys()].filter((c) => !categories.includes(c)).sort((a, b) => a.localeCompare(b, "es"));
    return [...categories, ...extras].map((c) => ({ cat: c, n: count.get(c) ?? 0, suelta: !categories.includes(c) }));
  }, [categories, products]);

  const mover = (de: string, a: string) => {
    const ids = products.filter((p) => p.category === de).map((p) => p.id);
    if (ids.length) bulkUpdateProducts(ids.map((id) => ({ id, patch: { category: a } })));
    return ids.length;
  };

  const agregar = (e: React.FormEvent) => {
    e.preventDefault();
    const v = nueva.trim();
    if (!v) return;
    const ya = lista.find((x) => igual(x.cat, v));
    if (ya && !ya.suelta) return toast.error(`Ya existe "${ya.cat}".`);
    updateSettings({ categories: [...categories, ya?.cat ?? v] });
    setNueva("");
  };

  const abrir = (a: Accion) => {
    setAccion(a);
    if (a?.tipo === "renombrar") setNombre(a.cat);
    if (a?.tipo === "borrar") setDestino(lista.find((x) => x.cat !== a.cat)?.cat ?? "");
  };

  const renombrar = () => {
    if (accion?.tipo !== "renombrar") return;
    const de = accion.cat;
    const a = nombre.trim();
    if (!a) return toast.error("Escribí el nombre nuevo.");
    if (a === de) return setAccion(null);
    // Si ya existe otra con ese nombre (aunque cambien mayúsculas o tildes), se juntan.
    const existente = lista.find((x) => x.cat !== de && igual(x.cat, a))?.cat;
    const final = existente ?? a;
    const n = mover(de, final);
    const sinDe = categories.filter((c) => c !== de);
    const i = categories.indexOf(de);
    let next = sinDe.includes(final) ? sinDe : i >= 0 ? categories.map((c) => (c === de ? final : c)) : [...sinDe, final];
    next = next.filter((c, j) => next.indexOf(c) === j);
    updateSettings({ categories: next });
    toast.success(existente ? `"${de}" se juntó con "${final}" (${n} artículos)` : `Ahora se llama "${final}"${n ? ` (${n} artículos)` : ""}`);
    setAccion(null);
  };

  const borrar = () => {
    if (accion?.tipo !== "borrar") return;
    const de = accion.cat;
    const usados = lista.find((x) => x.cat === de)?.n ?? 0;
    if (usados && !destino) return toast.error("Elegí a qué categoría pasan sus artículos.");
    const n = usados ? mover(de, destino) : 0;
    const next = categories.filter((c) => c !== de);
    if (n && !next.includes(destino)) next.push(destino);
    updateSettings({ categories: next });
    toast.success(n ? `Categoría borrada. ${n} artículos pasaron a "${destino}"` : "Categoría borrada");
    setAccion(null);
  };

  const actual = accion ? lista.find((x) => x.cat === accion.cat) : undefined;
  const choca = accion?.tipo === "renombrar" ? lista.find((x) => x.cat !== accion.cat && igual(x.cat, nombre.trim()))?.cat : undefined;

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">Categorías</p>
      <p className="-mt-1 text-sm text-gris">Los cambios se guardan al momento y pasan a todos los artículos de la categoría.</p>
      <ul className="flex flex-col divide-y divide-linea rounded-xl border border-linea">
        {lista.map(({ cat, n, suelta }) => (
          <li key={cat} className="flex min-h-12 items-center gap-2 pl-3">
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">
              {cat}
              {suelta && <span className="ml-2 font-normal text-gris">(no está en la lista)</span>}
            </span>
            <span className="num shrink-0 text-sm text-gris">{n === 1 ? "1 artículo" : `${n} artículos`}</span>
            <IconButton label={`Cambiar el nombre de ${cat}`} onClick={() => abrir({ tipo: "renombrar", cat })}>
              <PencilSimpleIcon size={18} />
            </IconButton>
            <IconButton label={`Borrar ${cat}`} onClick={() => abrir({ tipo: "borrar", cat })}>
              <TrashIcon size={18} />
            </IconButton>
          </li>
        ))}
        {lista.length === 0 && <li className="p-3 text-sm text-gris">Todavía no hay categorías.</li>}
      </ul>
      <form className="flex gap-2" onSubmit={agregar}>
        <Input aria-label="Nueva categoría" placeholder="Ej: Riñoneras" value={nueva} onChange={(e) => setNueva(e.target.value)} className="max-w-xs" />
        <Button type="submit" variant="secondary">
          Agregar
        </Button>
      </form>

      <Dialog
        open={accion?.tipo === "renombrar"}
        onClose={() => setAccion(null)}
        title="Cambiar nombre"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAccion(null)}>
              Cancelar
            </Button>
            <Button onClick={renombrar}>{choca ? "Juntar" : "Guardar"}</Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            renombrar();
          }}
        >
          <Field
            label="Nombre"
            htmlFor="cat-nombre"
            hint={
              choca
                ? `Ya existe "${choca}": los ${actual?.n ?? 0} artículos de "${accion?.cat}" pasan ahí y queda una sola.`
                : actual?.n
                  ? `Se cambia en ${actual.n === 1 ? "1 artículo" : `${actual.n} artículos`}.`
                  : undefined
            }
          >
            <Input id="cat-nombre" autoFocus value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </Field>
        </form>
      </Dialog>

      <Dialog
        open={accion?.tipo === "borrar"}
        onClose={() => setAccion(null)}
        title="Borrar categoría"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAccion(null)}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={borrar} disabled={!!actual?.n && !destino}>
              Borrar
            </Button>
          </>
        }
      >
        {actual?.n ? (
          <Field label={`"${actual.cat}" tiene ${actual.n === 1 ? "1 artículo" : `${actual.n} artículos`}. ¿A qué categoría pasan?`} htmlFor="cat-destino">
            <Select id="cat-destino" value={destino} onChange={(e) => setDestino(e.target.value)}>
              {lista
                .filter((x) => x.cat !== actual.cat)
                .map((x) => (
                  <option key={x.cat} value={x.cat}>
                    {x.cat}
                  </option>
                ))}
            </Select>
          </Field>
        ) : (
          <p className="text-sm">Se borra &quot;{accion?.cat}&quot;. No tiene artículos.</p>
        )}
        {!!actual?.n && lista.length < 2 && <p className="mt-2 text-sm text-gris">Primero agregá otra categoría para pasar los artículos.</p>}
      </Dialog>
    </div>
  );
}
