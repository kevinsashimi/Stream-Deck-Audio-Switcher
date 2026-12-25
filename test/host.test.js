import test from "node:test";
import assert from "node:assert/strict";
import { WebSocketServer } from "ws";
import {
  existsSync,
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
 if(args[0]==="endpoints"){
 const disabled=fs.readFileSync("disabled","utf8")
 return done(null,{stdout:["a","b"].map(id=>["output",Number(id===current),id,id,disabled===id?2:disabled==="offline"&&id==="b"?8:1].join("\\t")).join("\\n")})
 }
 if(args[0]==="reconnect"){
 fs.appendFileSync("attempts", args[2])
 setTimeout(()=>fs.writeFileSync("disabled",""),310)
 return done(null,{stdout:""})
 }
 if(args[0]==="disconnect"){
 fs.writeFileSync("disabled","offline")
 fs.writeFileSync("current","a")
 return done(null,{stdout:"requested"})
 }
 if(args[0]==="disable"||args[0]==="enable"){
 fs.writeFileSync("disabled",args[0]==="disable"?args[2]:"")
 if(current===args[2]&&args[0]==="disable")fs.writeFileSync("current","b")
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
    const messages = on(ws, "message", { signal: AbortSignal.timeout(9500) });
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
    const disabledFile = join(cwd, "disabled");
    writeFileSync(disabledFile, "");
    send("willAppear", "toggle", {}, toggle);
    const enabled = (await receive("setImage", "toggle")).payload.image;
    assert.equal((await receive("setTitle", "toggle")).payload.title, "");
    send("keyDown", "toggle", {}, toggle);
    send("keyUp", "toggle", {}, toggle);
    const restored = (await receive("setSettings", "toggle")).payload;
    assert.equal(restored.rows[0].restoreId, "a");
    assert.equal(restored.rows[0].behavior, undefined);
    const disabled = (await receive("setImage", "toggle")).payload.image;
    assert.notEqual(enabled, disabled);
    assert.equal(readFileSync(disabledFile, "utf8"), "a");
    assert.equal(readFileSync(join(cwd, "current"), "utf8"), "b");
    send("willDisappear", "toggle", {}, toggle);
    send("willAppear", "toggle", restored, toggle);
    assert.equal((await receive("setImage", "toggle")).payload.image, disabled);
    send("keyDown", "toggle", restored, toggle);
    send("keyUp", "toggle", restored, toggle);
    assert.equal((await receive("setImage", "toggle")).payload.image, enabled);
    assert.equal(readFileSync(disabledFile, "utf8"), "");
    writeFileSync(disabledFile, "b");
    assert.equal((await receive("setImage", "toggle")).payload.image, disabled);
    send("willDisappear", "toggle", {}, toggle);
    writeFileSync(disabledFile, "");
    const wireless = {
      rows: [
        {
          id: "b",
          flow: "output",
          offline: { icon: "monitor", offBg: "#234567", showStatus: true },
        },
      ],
    };
    send("willAppear", "wireless", wireless, toggle);
    const wirelessEnabled = (await receive("setImage", "wireless")).payload
      .image;
    send("keyDown", "wireless", wireless, toggle);
    const offlineImage = (await receive("setImage", "wireless")).payload.image;
    assert.match(
      Buffer.from(offlineImage.split(",")[1], "base64").toString(),
      /#234567/,
    );
    assert.equal(
      (await receive("setTitle", "wireless")).payload.title,
      "Offline",
    );
    assert.equal(readFileSync(disabledFile, "utf8"), "offline");
    send("keyUp", "wireless", wireless, toggle);
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal(readFileSync(disabledFile, "utf8"), "offline");
    assert.equal(existsSync(join(cwd, "attempts")), false);
    for (let i = 0; i < 2; i++) {
      send("keyDown", "wireless", wireless, toggle);
      send("keyUp", "wireless", wireless, toggle);
    }
    const frame = (await receive("setImage", "wireless")).payload.image;
    assert.match(
      Buffer.from(frame.split(",")[1], "base64").toString(),
      /Reconnecting/,
    );
    assert.notEqual(
      (await receive("setImage", "wireless")).payload.image,
      frame,
    );
    while (
      (await receive("setImage", "wireless")).payload.image !== wirelessEnabled
    ) {}
    assert.equal(readFileSync(join(cwd, "attempts"), "utf8"), "b");
    send("willDisappear", "wireless", {}, toggle);
    external("blocked");
    send("keyDown", "Sound Settings", {}, manifest.Actions[2].UUID);
    assert.equal((await receive("showAlert")).context, "Sound Settings");
    send("keyDown");
    assert.equal((await receive("showAlert")).context, "first");
  },
);
