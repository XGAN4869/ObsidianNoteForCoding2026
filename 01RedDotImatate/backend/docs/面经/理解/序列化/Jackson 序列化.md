# Jackson 序列化：VO 怎么变成 JSON 里的字段名

以 `NotePublishVO` 为例。

## VO 为什么能变成 JSON 里的字段名（`noteId` 从哪来）

关键：**JSON 序列化由 Jackson 负责，VO 的字段名就是 JSON 的 key，而字段名是你自己起的。**

完整链路（以 publish 为例）：

```
Controller return Result.success(vo)
  → @RestController 的 @ResponseBody 触发 Jackson 序列化
  → Jackson 读 Result 的字段：code / message / data / timestamp
  → data 里是 VO，Jackson 继续读 VO 的字段（通过 @Data 生成的 getter）
  → VO 的字段名 noteId → JSON 的 "noteId"
```

```java
public class NotePublishVO {
    private Long noteId;   // 你起的名字，带 "note" 前缀 → JSON 里就是 "noteId"
}
```

序列化结果：

```json
{ "code": 200, "message": "ok", "data": { "noteId": 123 }, "timestamp": 1730000000000 }
```

**为什么有 `note` 前缀？** 因为你在 VO 里把字段起名叫 `noteId`。字段名是你自己定的——起名 `id`，JSON 就是 `"id": 123`。**没有魔法，字段名照搬进 JSON。**

**VO 就是一个装着字段的盒子**：`vo.setNoteId(123)` = 把 123 塞进 `noteId` 格；Jackson 序列化时，格子的名字 `noteId` 就是 JSON 的 key。

## 不写 VO（直接返回 Long）会怎样？

也能跑，只是 `data` 是裸数字：

```java
public Result<Long> publish(...) {
    return Result.success(noteService.publish(form));   // 直接返回 123
}
```

```json
{ "code": 200, "message": "ok", "data": 123, "timestamp": ... }
```

`data` 变成裸数字 `123`，**没有 `noteId` 这个字段名**——前端拿到 `123` 不知道是什么。所以包 VO 的价值就是：**给 `data` 里的值一个字段名，让 JSON 自描述**。

## VO 侧的注解

| 注解 | 来源 | 意思 |
| --- | --- | --- |
| `@Data` | Lombok | 生成 getter/setter——Jackson 靠 getter 读字段 |
| `@Schema(description)` | SpringDoc | 接口文档里描述这个字段 |
| `@JsonFormat` | Jackson | JSON 序列化时格式化字段（如时间 `yyyy-MM-dd HH:mm:ss`） |

---

相关：[[Service 与 VO]]、[[DTO 分类]]
