// Practice for the Packets, Byte by Byte track. See ./index.js for the format.
import { norm } from "../flags.js";
import { tcpFrame, mac } from "../challenges/pkt.js";

const two = (n) => String(n).padStart(2, "0");
const text = (name, note, data) => ({ name, kind: "text", note, data });
const hex = (name, note, data) => ({ name, kind: "hex", note, data });
const addr = (ctx, a) => `${a}.${ctx.int(11, 250)}.${ctx.int(11, 250)}`;
const frame = (ctx, over = {}) => tcpFrame({ smac: mac(ctx), dmac: mac(ctx, "00:16:3e"), src: addr(ctx, "10.21"), dst: addr(ctx, "172.20"), sport: ctx.int(49152, 65000), dport: 443, seq: ctx.int(0x10000000, 0x7ffffff0), ack: ctx.int(0x10000000, 0x7ffffff0), ...over });

export default [
  { id: "x-pkt-srcport", after: "pkt-layers", title: "Which Port Did It Leave From", objective: "One raw frame. Decode the TCP header by hand and submit the source port as a decimal number.",
    answerLabel: "Source port", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) { return { files: [hex("frame.bin", "One Ethernet frame, raw. Ethernet is 14 bytes and this IP header is 20, so TCP starts at offset 0x22 (34).", frame(ctx, { payload: "GET /health HTTP/1.1\r\nHost: api.internal.example\r\n\r\n", dport: 8080 }))] }; },
    check: (input, ctx, env) => norm.num(input) === ((env.files[0].data[34] << 8) | env.files[0].data[35]),
    hints: ["The source port is the first two bytes of the TCP header: offsets 0x22 and 0x23.", "Read the two bytes as one big-endian number: first byte × 256 + second byte. The Toolkit converts hex to decimal."],
    explain: "The TCP header starts right after 14 bytes of Ethernet and 20 bytes of IP, at offset 34 (`0x22`). Its first two bytes are the source port, most significant byte first. Join the two bytes into one hex number and convert to decimal.\n\n**Defender's point:** a high, random-looking source port and a well-known destination port is what a normal client connection looks like. A well-known *source* port on an outbound connection deserves a second look.",
    solve: (env) => String((env.files[0].data[34] << 8) | env.files[0].data[35]) },
  { id: "x-pkt-ttl-byte", after: "pkt-layers", title: "One Byte of Lifetime", objective: "One raw frame. Find the IP header's TTL field and submit it as a decimal number.",
    answerLabel: "TTL", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) { return { files: [hex("frame.bin", "One Ethernet frame, raw.", frame(ctx, { ttl: ctx.pick([64, 128, 255]) - ctx.int(1, 14), payload: "PING" }))] }; },
    check: (input, ctx, env) => norm.num(input) === env.files[0].data[22],
    hints: ["Use the lesson's header map: the IP header starts at offset 0x0e, and TTL is the ninth byte of it.", "That is offset 0x16 (22): the seventh byte of the second row."],
    explain: "The IP header begins at offset 14. TTL is its ninth byte, so offset 22 (`0x16`): in the hex viewer, row `00000010`, seventh byte. It is a single byte, so there is no byte order to worry about; just convert hex to decimal.\n\n**Defender's point:** TTL starts at a value the sender's operating system chooses (commonly 64, 128 or 255) and drops by one per router, so the value you see hints at both the sender's OS and its distance.",
    solve: (env) => String(env.files[0].data[22]) },
  { id: "x-pkt-endian-seq", after: "pkt-endian", title: "Four Bytes, One Number", objective: "One raw frame. Read the 32-bit TCP sequence number in network byte order and submit it as a decimal number.",
    answerLabel: "Sequence number", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) { return { files: [hex("frame.bin", "One Ethernet frame, raw. The sequence number is bytes 4 to 7 of the TCP header (offsets 0x26 to 0x29).", frame(ctx, { flags: 0x02 }))] }; },
    check: (input, ctx, env) => { const d = env.files[0].data; return norm.num(input) === ((d[38] << 24) | (d[39] << 16) | (d[40] << 8) | d[41]) >>> 0; },
    hints: ["Network byte order is big-endian: the first byte is the most significant.", "Write the four bytes at 0x26 to 0x29 side by side as one 8-digit hex number and convert that to decimal."],
    explain: "The sequence number is the four bytes at offsets 38 to 41. Network byte order puts the most significant byte first, so read them left to right as one 8-digit hex number, then convert to decimal. Reading them in the other order (as a little-endian x86 machine would without `ntohl`) gives a completely different number.\n\n**Defender's point:** every multi-byte field that comes off the network must go through `ntohs` or `ntohl` before it is used. Skipping that is a classic source of parsers that work in testing and fail, or become exploitable, on real traffic.",
    solve: (env) => { const d = env.files[0].data; return String(((d[38] << 24) | (d[39] << 16) | (d[40] << 8) | d[41]) >>> 0); } },
  { id: "x-pkt-endian-total", after: "pkt-endian", title: "How Long Does the Header Say", objective: "One raw frame. Read the IP header's total-length field and submit it as a decimal number of bytes.",
    answerLabel: "IP total length", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) { return { files: [hex("frame.bin", "One Ethernet frame, raw. Total length is bytes 2 and 3 of the IP header (offsets 0x10 and 0x11).", frame(ctx, { dport: 25, payload: `MAIL FROM:<${ctx.word()}@mail.example>\r\n${"X".repeat(ctx.int(190, 420))}` }))] }; },
    check: (input, ctx, env) => norm.num(input) === ((env.files[0].data[16] << 8) | env.files[0].data[17]),
    hints: ["Two bytes, big-endian: first byte × 256 + second byte.", "Check yourself: the frame is 14 bytes longer than this number, because the Ethernet header isn't counted."],
    explain: "Total length is the two bytes at offsets 16 and 17, big-endian. It counts the IP header and everything after it, so it should equal the frame size minus the 14-byte Ethernet header. Swapping the two bytes gives a wildly different value, which is the bug from the lesson.\n\n**Defender's point:** a robust parser compares the length a header claims with the number of bytes that really arrived, and drops the packet when they disagree.",
    solve: (env) => String((env.files[0].data[16] << 8) | env.files[0].data[17]) },
  { id: "x-pkt-flags-closed", after: "pkt-flags", title: "Count the Slammed Doors", objective: "A sensor logged the TCP flags byte of each packet while a host was probed. Submit how many probed ports answered with a reset.",
    answerLabel: "Closed ports", answerPlaceholder: "a number",
    workspace: { type: "files" },
    setup(ctx) {
      const scanner = "10.0.7." + ctx.int(2, 60), server = "10.0.7." + ctx.int(100, 200);
      const ports = ctx.shuffle([21, 22, 23, 25, 53, 80, 110, 139, 143, 443, 445, 993, 1433, 3306, 3389, 5432, 5900, 8080, 8443, 9200]).slice(0, 16);
      const closed = new Set(ctx.shuffle(ports).slice(0, ctx.int(6, 11))), lines = [];
      let ms = 0;
      const row = (s, sp, d, dp, f) => { ms += ctx.int(1, 9); lines.push(`04:31:${two(12 + Math.floor(ms / 1000))}.${String(ms % 1000).padStart(3, "0")} IP ${s}.${sp} > ${d}.${dp}: tcp flags=0x${f.toString(16).padStart(2, "0")}`); };
      for (const p of ports) { const sp = ctx.int(40000, 60000); row(scanner, sp, server, p, 0x02); row(server, p, scanner, sp, closed.has(p) ? 0x14 : 0x12); if (!closed.has(p)) row(scanner, sp, server, p, 0x04); }
      return { _n: closed.size, files: [text("sensor.log", "time, source.port > destination.port, and the raw flags byte.", lines.join("\n"))] };
    },
    check: (input, ctx, env) => norm.num(input) === env._n,
    hints: ["The flag bits: FIN 0x01, SYN 0x02, RST 0x04, PSH 0x08, ACK 0x10. A byte is the sum of the bits that are set.", "A closed port answers a SYN with RST+ACK, which is 0x14. Count those replies. The 0x04 packets come from the scanner, not the server."],
    explain: "A SYN (`0x02`) to a closed port is answered with RST+ACK: `0x04 + 0x10 = 0x14`. An open port answers SYN+ACK (`0x12`). Count the `0x14` lines sent by the server. The bare `0x04` packets go the other way: that is the scanner tearing down the half-open connections it never meant to finish.\n\n**Defender's point:** one source sending a SYN to many ports and resetting every one that answers is a SYN scan. A firewall that silently drops instead of resetting gives the scanner far less to work with.",
    solve: (env) => String(env.files[0].data.split("\n").filter((l) => /flags=0x14$/.test(l)).length) },
  { id: "x-pkt-seq-two", after: "pkt-seq", title: "Out of Order, With Repeats", objective: "The segments of one TCP stream arrived shuffled, and two of them were retransmitted. Reassemble the data by sequence number and submit the flag.",
    workspace: { type: "files" },
    setup(ctx) {
      const isn = ctx.int(200000, 3000000), segs = [];
      for (let off = 0; off < ctx.flag.length;) { const n = Math.min(ctx.int(4, 7), ctx.flag.length - off); segs.push({ seq: isn + off, data: ctx.flag.slice(off, off + n) }); off += n; }
      const dups = ctx.shuffle(segs.slice(1, -1)).slice(0, 2);
      const lines = ctx.shuffle([...segs, ...dups]).map((s) => `seq=${s.seq} len=${s.data.length} data="${s.data}"`);
      return { files: [text("segments.txt", "One direction of one connection, in the order the sensor saw the segments.", lines.join("\n"))] };
    },
    hints: ["Sort the lines by seq. Each segment's data belongs at that byte position in the stream.", "Two lines appear twice with the same seq. Keep one copy of each.", "A good check: each seq plus its len equals the next seq."],
    explain: "Sequence numbers are byte positions. Sort the segments by `seq`, drop the two repeats (same `seq`, same data), and join the data in order; `seq + len` of each piece equals the `seq` of the next, which confirms nothing is missing.\n\n**Defender's point:** this is what every TCP stack, and every intrusion-detection sensor, has to do before it can read a stream. A sensor that inspects packets one at a time can be evaded by splitting a pattern across segments.",
    solve: (env) => { const m = new Map(); for (const l of env.files[0].data.split("\n")) { const [, s, d] = l.match(/seq=(\d+) len=\d+ data="([^"]*)"/); m.set(Number(s), d); } return [...m.keys()].sort((a, b) => a - b).map((k) => m.get(k)).join(""); } },
  { id: "x-pkt-ttl-far", after: "pkt-ttl", title: "The Farthest Host", objective: "Five Linux servers (initial TTL 64) answered a ping sweep. Use the TTL of each reply to find the one that is the most router hops away and submit its IP address.",
    answerLabel: "IP of the farthest host", answerPlaceholder: "an IP address",
    workspace: { type: "pcap" },
    setup(ctx) {
      const mon = "10.0.3.5", hops = ctx.shuffle([1, 2, 3, 4, 6, 8, 10, 13]).slice(0, 5), packets = [];
      const hosts = hops.map((h) => ({ h, ip: `10.${ctx.int(20, 90)}.${ctx.int(1, 250)}.${ctx.int(2, 250)}` }));
      hosts.forEach((x, i) => {
        const t = 0.1 + i * 0.25;
        packets.push({ t, src: mon, dst: x.ip, proto: "ICMP", ttl: 64, len: 98, info: `Echo (ping) request id=0x2a41, seq=${i + 1}, ttl=64` });
        packets.push({ t: +(t + 0.003 + x.h * 0.002).toFixed(4), src: x.ip, dst: mon, proto: "ICMP", ttl: 64 - x.h, len: 98, info: `Echo (ping) reply id=0x2a41, seq=${i + 1}, ttl=${64 - x.h}` });
      });
      return { _ip: hosts.reduce((a, b) => (b.h > a.h ? b : a)).ip, packets };
    },
    check: (input, ctx, env) => norm.ip(input) === env._ip,
    hints: ["Each router a packet crosses subtracts 1 from its TTL.", "Hops = 64 minus the TTL you see in the reply. The reply with the lowest TTL travelled farthest."],
    explain: "All five hosts start their replies at TTL 64, and every router on the way subtracts one, so `64 − TTL` is the hop count. The reply with the smallest TTL crossed the most routers. Only the replies matter; the requests were sent by the monitor itself.\n\n**Defender's point:** hop counts from TTL are how tools such as traceroute map a network. For a defender, a host whose TTL suddenly changes may have moved, or something new may be sitting in the path.",
    solve: (env) => env.packets.filter((p) => p.dst === "10.0.3.5").reduce((a, b) => (b.ttl < a.ttl ? b : a)).src },
  { id: "x-pkt-arp-cache", after: "pkt-arp", title: "The Cache Changed", objective: "Two snapshots of a workstation's ARP cache, twenty minutes apart. The gateway's entry changed. Work out which host on the LAN now owns the gateway's address and submit that host's IP.",
    answerLabel: "Impersonating host's IP", answerPlaceholder: "an IP address",
    workspace: { type: "files" },
    setup(ctx) {
      const gwMac = mac(ctx, "00:1a:8c"), ips = ctx.shuffle(Array.from({ length: 180 }, (_, i) => i + 20)).slice(0, 6).sort((a, b) => a - b).map((n) => "192.168.1." + n);
      const hosts = ips.map((ip) => ({ ip, mac: mac(ctx, ctx.pick(["52:54:00", "3c:22:fb", "a4:83:e7", "f0:18:98"])) })), atk = ctx.pick(hosts);
      const snap = (gm) => [`? (192.168.1.1) at ${gm} [ether] on eth0`, ...hosts.map((h) => `? (${h.ip}) at ${h.mac} [ether] on eth0`)].join("\n");
      return { _ip: atk.ip, files: [text("arp-0900.txt", "Output of arp -an at 09:00.", snap(gwMac)), text("arp-0920.txt", "Output of arp -an at 09:20, after users reported slow browsing.", snap(atk.mac))] };
    },
    check: (input, ctx, env) => norm.ip(input) === env._ip,
    hints: ["Compare the line for 192.168.1.1 in the two files. Its MAC address is different in the second.", "In the second snapshot, the gateway's new MAC also appears on another line. That line is the real owner."],
    explain: "At 09:00 the gateway (`192.168.1.1`) has its own MAC. At 09:20 its entry holds a different MAC, and that same MAC is listed against another IP on the LAN. Two IPs sharing one MAC, one of them the gateway, means that host is answering for the gateway: ARP spoofing, which puts it in the middle of everyone's traffic.\n\n**Defender's point:** ARP has no authentication, so switches have to supply it. Dynamic ARP Inspection with DHCP snooping drops forged replies, and monitoring for a gateway MAC change catches it quickly.",
    solve: (env) => { const rows = env.files[1].data.split("\n").map((l) => l.match(/\(([\d.]+)\) at (\S+)/)); const gm = rows.find((r) => r[1] === "192.168.1.1")[2]; return rows.find((r) => r[2] === gm && r[1] !== "192.168.1.1")[1]; } },
  { id: "x-pkt-length-records", after: "pkt-length", level: 4, title: "One of These Records Lies", objective: "Six heartbeat records, each as raw hex: one type byte, a two-byte big-endian length, then the payload. In one of them the length field claims more bytes than the payload holds. Submit that record's number.",
    answerLabel: "Record number", answerPlaceholder: "1 to 6",
    workspace: { type: "files" },
    setup(ctx) {
      const bad = ctx.int(0, 5), lines = [];
      for (let i = 0; i < 6; i++) {
        const payload = [...`hb-${ctx.word()}`.slice(0, ctx.int(6, 11))].map((c) => c.charCodeAt(0)), claimed = i === bad ? ctx.pick([0x0100, 0x0400, 0x1000, 0x4000]) + payload.length : payload.length;
        lines.push(`record ${i + 1}: ${[0x01, claimed >> 8, claimed & 255, ...payload].map((b) => b.toString(16).padStart(2, "0")).join(" ")}`);
      }
      return { _n: bad + 1, files: [text("records.txt", "Captured heartbeat requests. Format: [type:1][length:2, big-endian][payload].", lines.join("\n"))] };
    },
    check: (input, ctx, env) => norm.num(input) === env._n,
    hints: ["For each record, bytes 2 and 3 are the claimed payload length. Count the bytes that follow them.", "In five records the claim equals the count. In one the first length byte isn't 00."],
    explain: "Skip the type byte, read the next two bytes as a big-endian length, and count the payload bytes after them. Five records are honest. One claims hundreds or thousands of bytes while carrying about ten; a handler that trusts the claim would copy that many bytes out of its own memory into the reply. That is the Heartbleed pattern.\n\n**Defender's point:** never trust a length that came from the sender. Check it against the number of bytes actually received before using it, and discard the record if it is larger.",
    solve: (env) => { for (const l of env.files[0].data.split("\n")) { const [, n, h] = l.match(/record (\d): (.+)/), b = h.split(" ").map((x) => parseInt(x, 16)); if (((b[1] << 8) | b[2]) > b.length - 3) return n; } return ""; } },
];
