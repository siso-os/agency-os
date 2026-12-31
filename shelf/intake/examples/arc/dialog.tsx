"use client";
import { Button } from "../arc/button/button";
import { Input } from "../arc/input/input";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "../arc/dialog/dialog";

export function DialogExample() {
  return (
    <Dialog><DialogTrigger asChild><Button>Rename the shop</Button></DialogTrigger><DialogContent title="Rename the shop" description="It changes on receipts too."><Input label="Name" defaultValue="Harbour Street Bakery" /><DialogClose asChild><Button>Save</Button></DialogClose></DialogContent></Dialog>
  );
}
