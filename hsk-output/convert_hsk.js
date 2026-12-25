const fs = require('fs');
const path = require('path');

const files = [
    { name: 'HSK1_3.0.csv', level: 1 },
    { name: 'HSK2_3.0.csv', level: 2 },
    { name: 'HSK3_3.0.csv', level: 3 }
];

const vocabSql = "INSERT INTO public.vocab (hanzi, pinyin, meaning, hsk_level, category) VALUES\n";
const vocabEntries = [];

// Simple keyword-based categorization
function getCategory(hanzi, meaning) {
    const text = hanzi + meaning;
    // Chào hỏi (Greetings/Social) - Priority
    if (/你好|再见|谢谢|对不起|没关系|不客气|请|喂|问候|欢迎|祝/.test(text)) return 'Chào hỏi';
    if (/你|我|thế nào|bao nhiêu|này|kia|đó|của|ai|gì|đâu/.test(text)) return 'Giao tiếp';
    
    if (/爸|妈|弟|兄|姐|妹|子|妻|夫|奶|爷|亲|儿子|女儿|孩子/.test(text)) return 'Gia đình';
    if (/吃|喝|菜|饭|水|茶|咖啡|肉|蛋|鱼|果|糖|甜|咸|酸|苦|苹果|米饭/.test(text)) return 'Ăn uống';
    if (/学|教|书|笔|字|考试|成绩|词|语法|历史|数学|课|老师|学生/.test(text)) return 'Trường học';
    if (/年|月|日|号|点|分|秒|时间|今天|昨天|明天|现在|过去|将来|季节|春|夏|秋|冬|平时|时候/.test(text)) return 'Thời gian';
    if (/站|场|馆|店|山|河|城|路|里|外|左|right|右|东|西|南|北|这里|那里|环境|地址|北京|中国/.test(text)) return 'Địa điểm';
    if (/车|机|船|飞|坐|骑|交通|路|票|航班|换|办|出|出租车|飞机/.test(text)) return 'Giao thông';
    if (/工|职|薪|工资|生意|面试|应聘|管理|安排|计划|任务|工作|医生/.test(text)) return 'Công việc';
    if (/看|听|玩|游|影|视|播|唱|跳|画|新|网|游戏|兴趣|电视|电影/.test(text)) return 'Giải trí';
    if (/狗|猫|马|鸟|熊|虎|动物/.test(text)) return 'Động vật';
    if (/钱|元|角|分|买|卖|贵|便宜|打折|现金|信用卡/.test(text)) return 'Mua sắm';
    if (/(^天气$)|(下雨)|(下雪)|(晴天)|(冷)|(热)|(温度)/.test(text)) return 'Thời tiết';
    if (/身|疼|病|医|院|药|洗|澡|睡|健康|习惯|皮肤|胳膊|身体/.test(text)) return 'Sức khỏe';
    if (/心|爱|情|哭|笑|难|怕|担心|后悔|愉快|开心|满意|激动|害羞|高兴|喜欢/.test(text)) return 'Cảm xúc';
    if (/好|坏|大|小|多|少|重|轻|长|短|快|慢|准|错|新|旧|干净|脏|深|浅|漂亮/.test(text)) return 'Tính chất';
    if (/一|二|三|四|五|六|七|八|九|十|百|千|万|倍|数字|多少|几/.test(text)) return 'Số lượng';
    return 'Khác';
}

function escapeSql(str) {
    if (!str) return '';
    return str.replace(/'/g, "''").trim();
}

function parseCsv(content) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    content = content.replace(/^\uFEFF/, '');

    for (let i = 0; i < content.length; i++) {
        const char = content[i];
        if (inQuotes) {
            if (char === '"' && content[i + 1] === '"') {
                field += '"';
                i++;
            } else if (char === '"') {
                inQuotes = false;
            } else {
                field += char;
            }
        } else if (char === '"' && field.length === 0) {
            inQuotes = true;
        } else if (char === ',') {
            row.push(field);
            field = '';
        } else if (char === '\n' || char === '\r') {
            if (char === '\r' && content[i + 1] === '\n') i++;
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
        } else {
            field += char;
        }
    }

    if (inQuotes) throw new Error('CSV contains an unterminated quoted field.');
    if (field.length || row.length) {
        row.push(field);
        rows.push(row);
    }
    return rows;
}

files.forEach(file => {
    const filePath = path.join(__dirname, file.name);
    if (!fs.existsSync(filePath)) {
        throw new Error(`File not found: ${file.name}`);
    }
    const rows = parseCsv(fs.readFileSync(filePath, 'utf8'));

    rows.forEach((parts, index) => {
        const [hanzi = '', pinyin = '', meaning = ''] = parts.map(value => value.trim());
        if (!hanzi && !pinyin && !meaning) return;
        if (index === 0 && hanzi.toLowerCase() === 'hanzi') return;
        if (!hanzi || !pinyin || !meaning) {
            throw new Error(`Incomplete vocabulary row ${index + 1} in ${file.name}.`);
        }

        const cat = getCategory(hanzi, meaning);
        vocabEntries.push(`('${escapeSql(hanzi)}', '${escapeSql(pinyin)}', '${escapeSql(meaning)}', ${file.level}, '${cat}')`);
    });
});

if (!vocabEntries.length) throw new Error('No vocabulary rows were found.');

const output = `
-- FINAL HSK IMPORT SCRIPT
-- Replaces imported HSK1-4 vocabulary with HSK 3.0 HSK1-3.
-- Keeps teacher-created vocabulary and all existing short_sentences.

BEGIN;

DELETE FROM public.vocab
WHERE hsk_level BETWEEN 1 AND 4
  AND created_by IS NULL;

${vocabSql}${vocabEntries.join(',\n')};

NOTIFY pgrst, 'reload schema';
COMMIT;
`;

fs.writeFileSync(path.join(__dirname, 'FINAL_HSK_IMPORT.sql'), output);
console.log("Generated FINAL_HSK_IMPORT.sql with " + vocabEntries.length + " words.");
