"use client";
import { CardStack } from "../arc/card-stack/card-stack";

export function CardStackExample() {
  return (
    <CardStack items={[{ id: "rye", name: "Seeded rye" }, { id: "olive", name: "Olive and thyme" }, { id: "milk", name: "Milk loaf" }]} getKey={(one) => one.id} getLabel={(one) => one.name} renderCard={(one) => <h3 style={{ margin: 0, padding: 28, fontSize: 24 }}>{one.name}</h3>} labels={{ left: "Not this week", right: "Bake it" }} onDecide={() => {}} />
  );
}
