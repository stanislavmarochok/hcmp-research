"""Publish the attributed primitive graphs without changing archival releases."""
import json
import subprocess
from pathlib import Path

SCRIPT = Path(__file__).with_name('build-compositions.mjs')
ROOT = SCRIPT.parents[1] / 'library'


def build_graphs():
    return json.loads(subprocess.check_output(['node', str(SCRIPT)]))


def catalog_bytes(catalog, graphs):
    # Keep one compact graph per record so the catalog remains easy to diff.
    packed = {}
    for symbol in catalog['symbols']:
        key = symbol['id']
        if key not in graphs:
            raise ValueError(f'No visual trace for {key}')
        graph = dict({'version':1, 'status':'provisional', 'sampleId':symbol['samples'][0]['id']}, **graphs[key])
        packed[key] = json.dumps(graph, separators=(',', ':'))
        symbol['composition'] = key
    lines = json.dumps(catalog, ensure_ascii=False, indent=2).splitlines()
    for i, line in enumerate(lines):
        if line.startswith('      "composition": '):
            key = json.loads(line.split(': ', 1)[1].rstrip(','))
            lines[i] = '      "composition": ' + packed[key] + (',' if line.endswith(',') else '')
    for symbol in catalog['symbols']:
        symbol['composition'] = json.loads(packed[symbol['id']])
    return ('\n'.join(lines)+'\n').encode()


if __name__ == '__main__':
    graphs = build_graphs()
    output = {}
    for filename in ['catalog.json', 'legacy-references.json']:
        path = ROOT / filename
        source = json.loads(path.read_bytes())
        output[path] = catalog_bytes(source, graphs)
        assert json.loads(output[path]) == source
        print(filename, len(source['symbols']))
    for path, data in output.items():
        path.write_bytes(data)
