import test from "node:test";
import assert from "node:assert/strict";
import { WebSocketServer } from "ws";
import {
  readFileSync,
  mkdtempSync,
  copyFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once, on } from "node:events";
import manifest from "../manifest.json" with { type: "json" };

test(
  "bundled SDK registers, handles two keys, switches, polls external changes and alerts on failure",
  { timeout: 12000 },
  async (t) => {
    // No Windows executable is copied. Replace the child process boundary before loading the bundle.
    const cwd = mkdtempSync(join(tmpdir(), "mock-deck-"));
    const dir = "dist/" + manifest.UUID + ".sdPlugin/";
    for (const file of ["plugin.js", "manifest.json"])
      copyFileSync(dir + file, join(cwd, file));
    copyFileSync(dir + "brand.png", join(cwd, "音 楽.png"));
    writeFileSync(
      join(cwd, "mock.cjs"),
      `
 const fs=require('node:fs')
 require('node:child_process').execFile=(exe,args,options,done)=>{
 if(exe.endsWith("picker.exe"))return done(null,{stdout:require("node:path").resolve("音 楽.png")})
 let current=fs.readFileSync('current','utf8')
 if(args[0]==="volumes"){
 const muted=fs.readFileSync("muted","utf8")
 return done(null,{stdout:["a","b"].map(id=>["output",Number(id===current),id,id,Number(id===muted)].join("\\t")).join("\\n")})
 }
 if(args[0]==="toggle"){
 const id=args[2]||current
 fs.writeFileSync("muted",fs.readFileSync("muted","utf8")===id?"":id)
 return done(null,{stdout:""})
 }
 if(args.length===1){
 fs.appendFileSync("shortcuts",args[0]+",")
 return current==="blocked"?done(new Error("blocked")):done(null,{stdout:""})
 }
 if(args.length){
 if(current==='blocked')return done(new Error('unavailable'))
 fs.writeFileSync('current',args[1])
 }
 done(null,{stdout:['a','b'].map(id=>['output',Number(id===current),id,id].join('\\t')).join('\\n')})
 }`,
    );
    const external = (id) => writeFileSync(join(cwd, "current"), id);
    external("a");
    const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
    await once(server, "listening");
    const info = {
      application: { version: "7.1.0.0", platform: "windows", language: "en" },
      devices: [
        { id: "deck", type: 0, name: "Mock", size: { rows: 3, columns: 5 } },
      ],
    };
    const child = spawn(
      process.execPath,
      [
        "-r",
        "./mock.cjs",
        "plugin.js",
        "-port",
        String(server.address().port),
        "-pluginUUID",
        manifest.UUID,
        "-registerEvent",
        "registerPlugin",
        "-info",
        JSON.stringify(info),
      ],
      { cwd, stdio: "inherit" },
    );
    t.after(async () => {
      if (child.exitCode === null) {
        const exited = once(child, "exit");
        child.kill();
        await exited;
      }
      for (const client of server.clients) client.terminate();
      server.close();
      rmSync(cwd, { recursive: true, force: true });
    });
    const [ws] = await once(server, "connection", {
      signal: AbortSignal.timeout(4000),
    });
    const messages = on(ws, "message", { signal: AbortSignal.timeout(6500) });
    async function receive(event, context) {
      while (true) {
        const msg = JSON.parse((await messages.next()).value[0]);
        if (msg.event === event && (!context || msg.context === context))
          return msg;
      }
    }
    assert.equal((await receive("registerPlugin")).uuid, manifest.UUID);
    const rows = ["a", "b"].map((id) => ({
      uid: id,
      id,
      flow: "output",
      icon: id === "a" ? "speaker" : "headphones",
    }));
    function send(
      event,
      context = "first",
      settings = { rows },
      action = manifest.Actions[0].UUID,
    ) {
      ws.send(
        JSON.stringify({
          event,
          context,
          device: "deck",
          action,
          payload:
            event === "sendToPlugin"
              ? settings
              : {
                  controller: "Keypad",
                  coordinates: { row: 0, column: 0 },
                  settings,
                },
        }),
      );
    }
    for (const shortcut of manifest.Actions.slice(2)) {
      send("willAppear", shortcut.Name, {}, shortcut.UUID);
      send("keyDown", shortcut.Name, {}, shortcut.UUID);
    }
    send("willAppear");
    const first = (await receive("setImage")).payload.image;
    assert.equal(
      readFileSync(join(cwd, "shortcuts"), "utf8"),
      "settings,panel,",
    );
    assert.equal(readFileSync(join(cwd, "current"), "utf8"), "a");
    assert.equal((await receive("setTitle", "first")).payload.title, "a");
    send("willAppear", "second", { rows: [rows[1]] });
    const dim = (await receive("setImage", "second")).payload.image;
    send("propertyInspectorDidAppear");
    assert.equal(
      (await receive("sendToPropertyInspector")).payload.devices[0].active,
      true,
    );
    send("sendToPlugin", "first", { request: "pickIcon", id: "example" });
    const picked = (await receive("sendToPropertyInspector")).payload;
    assert.equal(picked.picker, "example");
    assert.ok(picked.image.startsWith("data:image/png;base64,iVBOR"));
    send("keyDown");
    const switched = (await receive("setImage", "first")).payload.image;
    assert.notEqual(first, switched);
    assert.notEqual(dim, switched);
    assert.equal((await receive("setImage", "second")).payload.image, switched);
    external("a");
    assert.equal((await receive("setImage", "first")).payload.image, first);
    send("didReceiveSettings", "second", { rows: [rows[0]] });
    await receive("setImage", "second");
    send("keyDown");
    send("keyDown");
    assert.equal((await receive("setTitle", "first")).payload.title, "b");
    assert.equal((await receive("setTitle", "first")).payload.title, "a");
    send("didReceiveSettings", "first", {
      rows: [{ ...rows[0], showName: false }, rows[1]],
    });
    assert.equal((await receive("setTitle", "first")).payload.title, "");
    send("didReceiveSettings", "first", {
      rows: [{ ...rows[0], showName: true, alias: "Soundbar" }],
    });
    assert.equal(
      (await receive("setTitle", "first")).payload.title,
      "Soundbar",
    );
    const toggle = manifest.Actions.find(
      (a) => a.Name === "Toggle Audio Device",
    ).UUID;
    const muteFile = join(cwd, "muted");
    writeFileSync(muteFile, "");
    send("willAppear", "mute", {}, toggle);
    const unmuted = (await receive("setImage", "mute")).payload.image;
    send("keyDown", "mute", {}, toggle);
    const muted = (await receive("setImage", "mute")).payload.image;
    assert.notEqual(unmuted, muted);
    assert.equal(readFileSync(muteFile, "utf8"), "a");
    send("keyDown", "mute", {}, toggle);
    assert.equal((await receive("setImage", "mute")).payload.image, unmuted);
    writeFileSync(muteFile, "a");
    assert.equal((await receive("setImage", "mute")).payload.image, muted);
    send(
      "didReceiveSettings",
      "mute",
      { rows: [{ id: "b", flow: "output" }] },
      toggle,
    );
    assert.equal((await receive("setImage", "mute")).payload.image, unmuted);
    send("keyDown", "mute", {}, toggle);
    assert.equal((await receive("setImage", "mute")).payload.image, muted);
    assert.equal(readFileSync(muteFile, "utf8"), "b");
    assert.equal(readFileSync(join(cwd, "current"), "utf8"), "a");
    send("willDisappear", "mute", {}, toggle);
    external("blocked");
    send("keyDown", "Sound Settings", {}, manifest.Actions[2].UUID);
    assert.equal((await receive("showAlert")).context, "Sound Settings");
    send("keyDown");
    assert.equal((await receive("showAlert")).context, "first");
  },
);
