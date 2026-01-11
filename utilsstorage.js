import fs from "fs";

const path = "./data/tournaments.json";

export function load() {
    if (!fs.existsSync(path)) fs.writeFileSync(path, "{}");
    return JSON.parse(fs.readFileSync(path));
}

export function save(data) {
    fs.writeFileSync(path, JSON.stringify(data, null, 4));
}