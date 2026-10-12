const client = require('../../Utils/opensearch');

function sourceHits(body) {
    return (body?.hits?.hits || []).map((h) => ({
        id: h._id,
        ...(h._source || {})
    }));
}

async function getDoc(index, id) {
    try {
        const r = await client.get({ index, id });
        if (!r.body?.found) return null;
        return { _id: r.body._id, _source: r.body._source };
    } catch (err) {
        if (err.meta?.statusCode === 404) return null;
        throw err;
    }
}

async function searchIndex(index, body) {
    const r = await client.search({
        index,
        body: { track_total_hits: true, ...body }
    });
    return r.body;
}

module.exports = { getDoc, searchIndex, sourceHits };
